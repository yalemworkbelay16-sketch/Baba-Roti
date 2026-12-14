const asyncHandler = require('express-async-handler');
const Employee = require('../models/Employee');
const HRAttendance = require('../models/HRAttendance');
const HRLeave = require('../models/HRLeave');
const HRPayroll = require('../models/HRPayroll');
const HROrgUnit = require('../models/HROrgUnit');
const HRRecord = require('../models/HRRecord');
const Notification = require('../models/Notification');
const User = require('../models/User');
const tg = require('../utils/telegramNotifier');
const POSOrder = require('../models/POSOrder');
const CaptainOrder = require('../models/CaptainOrder');

async function getMonthlyServiceChargePool(month, startDate, endDate) {
  let start;
  let end;
  if (startDate || endDate) {
    let sStr = startDate || endDate;
    let eStr = endDate || startDate;
    if (sStr > eStr) [sStr, eStr] = [eStr, sStr];
    start = new Date(sStr);
    start.setHours(0, 0, 0, 0);
    end = new Date(eStr);
    end.setHours(23, 59, 59, 999);
  } else {
    const [yr, mo] = String(month || currentYM()).split('-').map(Number);
    if (!yr || !mo) return 0;
    start = new Date(yr, mo - 1, 1, 0, 0, 0, 0);
    end = new Date(yr, mo, 0, 23, 59, 59, 999);
  }

  const [posRows, capRows] = await Promise.all([
    POSOrder.find({
      createdAt: { $gte: start, $lte: end },
      status: { $nin: ['voided', 'cancelled'] },
      serviceCharge: { $gt: 0 },
    }).select('serviceCharge').lean(),
    CaptainOrder.find({
      createdAt: { $gte: start, $lte: end },
      status: { $in: ['paid', 'billed'] },
      cashSaleRef: null,
      serviceCharge: { $gt: 0 },
    }).select('serviceCharge').lean(),
  ]);

  const posSum = posRows.reduce((s, r) => s + Number(r.serviceCharge || 0), 0);
  const capSum = capRows.reduce((s, r) => s + Number(r.serviceCharge || 0), 0);
  return Number((posSum + capSum).toFixed(2));
}

function todayYMD() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function currentYM() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const LEAVE_ENTITLEMENTS = {
  annual: 16,
  sick: 10,
  emergency: 5,
};

async function findEmployeeForUser(user) {
  if (!user) return null;
  const or = [];
  if (user.email) or.push({ email: String(user.email).trim().toLowerCase() });
  if (user.employeeId) or.push({ employeeId: String(user.employeeId).trim() });
  const digits = String(user.phone || '').replace(/\D/g, '');
  if (digits.length >= 9) {
    or.push({ phone: { $regex: digits.slice(-9) + '$' } });
  }
  if (or.length > 0) {
    const found = await Employee.findOne({ status: 'active', $or: or }).lean();
    if (found) return found;
  }
  if (user.name) {
    const parts = String(user.name).trim().split(/\s+/);
    if (parts[0]) {
      const rx = new RegExp(`^${parts[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
      const byName = await Employee.findOne({ status: 'active', firstName: rx }).lean();
      if (byName) return byName;
    }
  }
  return null;
}

async function computeLeaveBalance(employeeId) {
  const yr = String(new Date().getFullYear());
  const approvedLeaves = await HRLeave.find({
    employee: employeeId,
    status: 'approved',
    startDate: { $regex: `^${yr}-` },
  }).lean();

  const used = { annual: 0, sick: 0, emergency: 0, unpaid: 0, maternity: 0 };
  approvedLeaves.forEach((l) => {
    const t = l.leaveType || 'annual';
    used[t] = (used[t] || 0) + Number(l.days || 1);
  });

  return {
    annual: { entitled: LEAVE_ENTITLEMENTS.annual, used: used.annual, remaining: Math.max(0, LEAVE_ENTITLEMENTS.annual - used.annual) },
    sick: { entitled: LEAVE_ENTITLEMENTS.sick, used: used.sick, remaining: Math.max(0, LEAVE_ENTITLEMENTS.sick - used.sick) },
    emergency: { entitled: LEAVE_ENTITLEMENTS.emergency, used: used.emergency, remaining: Math.max(0, LEAVE_ENTITLEMENTS.emergency - used.emergency) },
  };
}

// ── GET /api/hr/overview ──────────────────────────────────────────────
const getHROverview = asyncHandler(async (req, res) => {
  const date = req.query.date || todayYMD();
  const month = req.query.month || currentYM();

  const [activeEmployees, todayAttendance, pendingLeaves, monthPayrolls] = await Promise.all([
    Employee.countDocuments({ status: 'active' }),
    HRAttendance.find({ date }).lean(),
    HRLeave.countDocuments({ status: 'pending' }),
    HRPayroll.find({ month }).lean(),
  ]);

  const presentToday = todayAttendance.filter((a) => a.status === 'present' || a.status === 'late').length;
  const absentToday = todayAttendance.filter((a) => a.status === 'absent').length;
  const onLeaveToday = todayAttendance.filter((a) => a.status === 'leave').length;
  const monthlyPayrollTotal = monthPayrolls.reduce((s, p) => s + Number(p.netPay || 0), 0);

  res.json({
    date,
    month,
    activeEmployees,
    presentToday,
    absentToday,
    onLeaveToday,
    pendingLeaves,
    monthlyPayrollTotal,
  });
});

// ── ATTENDANCE ────────────────────────────────────────────────────────
const getAttendance = asyncHandler(async (req, res) => {
  const date = req.query.date || todayYMD();
  const records = await HRAttendance.find({ date }).sort({ employeeName: 1 }).lean();
  res.json({ date, records });
});

const upsertAttendance = asyncHandler(async (req, res) => {
  const { employeeId, date, shift = 'Full Day', status = 'present', checkIn = '08:00', checkOut = '17:00', notes = '' } = req.body;
  if (!employeeId || !date) {
    res.status(400);
    throw new Error('Employee and date are required.');
  }
  const emp = await Employee.findById(employeeId).lean();
  if (!emp) {
    res.status(404);
    throw new Error('Employee not found.');
  }
  const employeeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.employeeId || 'Employee';

  const doc = await HRAttendance.findOneAndUpdate(
    { employee: emp._id, date },
    {
      $set: {
        employee: emp._id,
        employeeName,
        department: emp.department || '',
        date,
        shift,
        status,
        checkIn: status === 'absent' || status === 'leave' ? '' : checkIn,
        checkOut: status === 'absent' || status === 'leave' ? '' : checkOut,
        notes: String(notes || '').trim(),
        recordedBy: req.user?._id || null,
        recordedByName: req.user?.name || 'Admin',
      },
    },
    { upsert: true, new: true }
  );

  res.json(doc);
});

const bulkMarkAttendance = asyncHandler(async (req, res) => {
  const { date = todayYMD(), status = 'present', shift = 'Full Day' } = req.body;
  const employees = await Employee.find({ status: 'active' }).lean();
  if (!employees.length) {
    return res.json({ count: 0, records: [] });
  }

  const ops = employees.map((emp) => {
    const employeeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.employeeId || 'Employee';
    return {
      updateOne: {
        filter: { employee: emp._id, date },
        update: {
          $set: {
            employee: emp._id,
            employeeName,
            department: emp.department || '',
            date,
            shift,
            status,
            checkIn: status === 'absent' || status === 'leave' ? '' : '08:00',
            checkOut: status === 'absent' || status === 'leave' ? '' : '17:00',
            recordedBy: req.user?._id || null,
            recordedByName: req.user?.name || 'Admin',
          },
        },
        upsert: true,
      },
    };
  });

  await HRAttendance.bulkWrite(ops);
  const records = await HRAttendance.find({ date }).sort({ employeeName: 1 }).lean();
  res.json({ count: records.length, records });
});

// ── LEAVE REQUESTS ────────────────────────────────────────────────────
const getLeaves = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = {};
  if (status && status !== 'all') filter.status = status;
  const leaves = await HRLeave.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  res.json(leaves);
});

const createLeave = asyncHandler(async (req, res) => {
  const { employeeId, leaveType = 'annual', startDate, endDate, reason = '' } = req.body;
  if (!employeeId || !startDate || !endDate) {
    res.status(400);
    throw new Error('Employee, start date, and end date are required.');
  }
  const emp = await Employee.findById(employeeId).lean();
  if (!emp) {
    res.status(404);
    throw new Error('Employee not found.');
  }
  const employeeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.employeeId || 'Employee';
  const s = new Date(startDate);
  const e = new Date(endDate);
  const diffDays = Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);

  if (['annual', 'sick', 'emergency'].includes(leaveType)) {
    const bal = await computeLeaveBalance(emp._id);
    const rem = bal[leaveType]?.remaining ?? 0;
    if (diffDays > rem) {
      res.status(400);
      throw new Error(`Insufficient ${leaveType} leave balance. Remaining: ${rem} day(s), Requested: ${diffDays} day(s).`);
    }
  }

  const leave = await HRLeave.create({
    employee: emp._id,
    employeeName,
    department: emp.department || '',
    leaveType,
    startDate,
    endDate,
    days: Number.isFinite(diffDays) ? diffDays : 1,
    reason: String(reason || '').trim(),
    status: 'pending',
  });

  res.status(201).json(leave);
});

const reviewLeave = asyncHandler(async (req, res) => {
  const { status, reviewNote = '' } = req.body;
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    res.status(400);
    throw new Error('Invalid leave status.');
  }
  const leave = await HRLeave.findById(req.params.id);
  if (!leave) {
    res.status(404);
    throw new Error('Leave request not found.');
  }
  leave.status = status;
  leave.reviewNote = String(reviewNote || '').trim();
  leave.reviewedBy = req.user?._id || null;
  leave.reviewedByName = req.user?.name || 'Admin';
  leave.reviewedAt = new Date();
  await leave.save();

  // Notify the requesting employee in-app + via Telegram
  try {
    const emp = await Employee.findById(leave.employee).lean();
    if (emp) {
      const or = [];
      if (emp.email) or.push({ email: String(emp.email).trim().toLowerCase() });
      if (emp.employeeId) or.push({ employeeId: String(emp.employeeId).trim() });
      const digits = String(emp.phone || '').replace(/\D/g, '');
      if (digits.length >= 9) or.push({ phone: { $regex: digits.slice(-9) + '$' } });
      const matchedUser = or.length > 0 ? await User.findOne({ isActive: { $ne: false }, $or: or }).lean() : null;

      const statusLabel = status === 'approved' ? 'APPROVED ✅' : status === 'rejected' ? 'REJECTED ❌' : 'UPDATED';
      if (matchedUser) {
        await Notification.create({
          user: matchedUser._id,
          type: 'system',
          title: `📅 Leave Request ${statusLabel}`,
          message: `Your ${leave.leaveType} leave (${leave.startDate} to ${leave.endDate}, ${leave.days} day(s)) was ${status} by ${leave.reviewedByName}.`,
          link: '/hr',
          isRead: false,
        }).catch(() => {});

        if (matchedUser.telegramChatId && typeof tg.sendToOne === 'function') {
          tg.sendToOne(
            matchedUser.telegramChatId,
            `📅 <b>LEAVE REQUEST ${statusLabel}</b>\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `👤 <b>Employee:</b> ${leave.employeeName}\n` +
            `📌 <b>Type:</b> ${leave.leaveType}\n` +
            `🗓️ <b>Dates:</b> ${leave.startDate} → ${leave.endDate} (${leave.days} day(s))\n` +
            `✍️ <b>Reviewed By:</b> ${leave.reviewedByName}`
          );
        }
      }
    }
  } catch (_) {}

  res.json(leave);
});

const getEmployeeLeaveBalance = asyncHandler(async (req, res) => {
  const emp = await Employee.findById(req.params.employeeId).lean();
  if (!emp) {
    res.status(404);
    throw new Error('Employee not found.');
  }
  const balance = await computeLeaveBalance(emp._id);
  res.json({ employeeId: emp._id, balance });
});

const deleteLeave = asyncHandler(async (req, res) => {
  const leave = await HRLeave.findById(req.params.id);
  if (!leave) {
    res.status(404);
    throw new Error('Leave request not found.');
  }
  await leave.deleteOne();
  res.json({ ok: true });
});

// ── PAYROLL ───────────────────────────────────────────────────────────
const getPayroll = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  const month = (startDate && endDate) ? `${startDate}_to_${endDate}` : (req.query.month || currentYM());
  const [rows, serviceChargePool] = await Promise.all([
    HRPayroll.find({ month }).sort({ employeeName: 1 }).lean(),
    getMonthlyServiceChargePool(month, startDate, endDate),
  ]);
  res.json({ month, serviceChargePool, records: rows });
});

const generateMonthlyPayroll = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.body;
  const month = (startDate && endDate) ? `${startDate}_to_${endDate}` : (req.body.month || currentYM());
  const [employees, serviceChargePool] = await Promise.all([
    Employee.find({ status: 'active' }).lean(),
    getMonthlyServiceChargePool(month, startDate, endDate),
  ]);
  if (!employees.length) {
    return res.json({ month, serviceChargePool, records: [] });
  }

  const perEmployeeSC = Number((serviceChargePool / employees.length).toFixed(2));

  for (const emp of employees) {
    const baseSalary = Number(emp.salary || 0);
    const existing = await HRPayroll.findOne({ employee: emp._id, month });
    if (existing) {
      if (existing.status === 'draft' && Number(existing.baseSalary || 0) !== baseSalary) {
        existing.baseSalary = baseSalary;
        existing.netPay = Math.max(
          0,
          baseSalary +
            Number(existing.serviceChargeShare || 0) +
            Number(existing.overtimePay || 0) +
            Number(existing.bonus || 0) -
            Number(existing.deductions || 0) -
            Number(existing.advance || 0)
        );
        await existing.save();
      }
      continue;
    }
    const employeeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.employeeId || 'Employee';
    await HRPayroll.create({
      employee: emp._id,
      employeeName,
      department: emp.department || '',
      position: emp.position || '',
      month,
      baseSalary,
      serviceChargeShare: perEmployeeSC,
      overtimePay: 0,
      bonus: 0,
      deductions: 0,
      advance: 0,
      netPay: Number((baseSalary + perEmployeeSC).toFixed(2)),
      status: 'draft',
      generatedBy: req.user?._id || null,
    });
  }

  const records = await HRPayroll.find({ month }).sort({ employeeName: 1 }).lean();
  res.json({ month, serviceChargePool, records });
});

const updatePayroll = asyncHandler(async (req, res) => {
  const row = await HRPayroll.findById(req.params.id);
  if (!row) {
    res.status(404);
    throw new Error('Payroll record not found.');
  }

  const fields = ['baseSalary', 'serviceChargeShare', 'overtimePay', 'bonus', 'deductions', 'advance'];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      row[f] = Math.max(0, Number(req.body[f]) || 0);
    }
  }
  if (req.body.notes !== undefined) row.notes = String(req.body.notes || '').trim();
  if (['draft', 'approved', 'paid'].includes(req.body.status)) {
    row.status = req.body.status;
    if (req.body.status === 'paid' && !row.paidAt) row.paidAt = new Date();
  }

  row.netPay = Math.max(
    0,
    Number(row.baseSalary || 0) +
      Number(row.serviceChargeShare || 0) +
      Number(row.overtimePay || 0) +
      Number(row.bonus || 0) -
      Number(row.deductions || 0) -
      Number(row.advance || 0)
  );

  await row.save();
  res.json(row);
});

const deletePayroll = asyncHandler(async (req, res) => {
  const row = await HRPayroll.findById(req.params.id);
  if (!row) {
    res.status(404);
    throw new Error('Payroll record not found.');
  }
  await row.deleteOne();
  res.json({ ok: true });
});

// ── PUBLIC ELECTRONIC PAYSLIP (QR Scan) ───────────────────────────────
const getPublicPayslip = asyncHandler(async (req, res) => {
  const row = await HRPayroll.findById(req.params.id).lean();
  if (!row) {
    res.status(404);
    throw new Error('Payslip not found.');
  }
  res.json({
    _id: row._id,
    slipNo: `PAY-${String(row.month || '').replace('-', '')}-${String(row._id).slice(-4).toUpperCase()}`,
    employeeName: row.employeeName,
    department: row.department || '—',
    position: row.position || '—',
    month: row.month,
    baseSalary: Number(row.baseSalary || 0),
    serviceChargeShare: Number(row.serviceChargeShare || 0),
    overtimePay: Number(row.overtimePay || 0),
    bonus: Number(row.bonus || 0),
    deductions: Number(row.deductions || 0),
    advance: Number(row.advance || 0),
    netPay: Number(row.netPay || 0),
    status: row.status || 'draft',
    paidAt: row.paidAt || null,
    createdAt: row.createdAt,
  });
});

// ── ORGANIZATION HIERARCHY ────────────────────────────────────────────
const getOrgUnits = asyncHandler(async (req, res) => {
  const units = await HROrgUnit.find({ isActive: true }).sort({ unitType: 1, name: 1 }).lean();
  res.json(units);
});

const createOrgUnit = asyncHandler(async (req, res) => {
  const { unitType = 'Department', name, code = '', parentName = '', headName = '', location = '' } = req.body;
  if (!name || !String(name).trim()) {
    res.status(400);
    throw new Error('Unit name is required.');
  }
  const unit = await HROrgUnit.create({
    unitType,
    name: String(name).trim(),
    code: String(code || '').trim(),
    parentName: String(parentName || '').trim(),
    headName: String(headName || '').trim(),
    location: String(location || '').trim(),
    createdBy: req.user?._id || null,
    updatedBy: req.user?._id || null,
  });
  res.status(201).json(unit);
});

const deleteOrgUnit = asyncHandler(async (req, res) => {
  const unit = await HROrgUnit.findById(req.params.id);
  if (!unit) {
    res.status(404);
    throw new Error('Organization unit not found.');
  }
  await unit.deleteOne();
  res.json({ ok: true });
});

// ── PERFORMANCE, TRAINING, DISCIPLINARY & SAFETY RECORDS ──────────────
const getHRRecords = asyncHandler(async (req, res) => {
  const { recordType } = req.query;
  const filter = {};
  if (recordType && recordType !== 'all') filter.recordType = recordType;
  const rows = await HRRecord.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  res.json(rows);
});

const createHRRecord = asyncHandler(async (req, res) => {
  const { recordType = 'performance', employeeId, title, rating = 5, effectiveDate = '', status = 'completed', notes = '' } = req.body;
  if (!employeeId || !title || !String(title).trim()) {
    res.status(400);
    throw new Error('Employee and title are required.');
  }
  const emp = await Employee.findById(employeeId).lean();
  if (!emp) {
    res.status(404);
    throw new Error('Employee not found.');
  }
  const employeeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.employeeId || 'Employee';
  const row = await HRRecord.create({
    recordType,
    employee: emp._id,
    employeeName,
    department: emp.department || '',
    title: String(title).trim(),
    rating: Math.min(5, Math.max(1, Number(rating) || 5)),
    effectiveDate: String(effectiveDate || todayYMD()),
    status,
    notes: String(notes || '').trim(),
    createdBy: req.user?._id || null,
    createdByName: req.user?.name || 'Admin',
  });
  res.status(201).json(row);
});

const deleteHRRecord = asyncHandler(async (req, res) => {
  const row = await HRRecord.findById(req.params.id);
  if (!row) {
    res.status(404);
    throw new Error('Record not found.');
  }
  await row.deleteOne();
  res.json({ ok: true });
});

// ── SELF-SERVICE: MY ATTENDANCE & LEAVE BALANCE ───────────────────────
const getMyHRStatus = asyncHandler(async (req, res) => {
  const emp = await findEmployeeForUser(req.user);
  if (!emp) {
    return res.json({
      employee: null,
      checkedIn: true, // don't nag if user has no linked Employee profile
      checkedOut: false,
      todayAttendance: null,
      leaveBalance: null,
      myLeaves: [],
    });
  }
  const date = todayYMD();
  const [todayAttendance, leaveBalance, myLeaves] = await Promise.all([
    HRAttendance.findOne({ employee: emp._id, date }).lean(),
    computeLeaveBalance(emp._id),
    HRLeave.find({ employee: emp._id }).sort({ createdAt: -1 }).limit(20).lean(),
  ]);

  res.json({
    employee: emp,
    date,
    checkedIn: Boolean(todayAttendance && todayAttendance.checkIn),
    checkedOut: Boolean(todayAttendance && todayAttendance.checkOut && todayAttendance.checkOut !== '17:00'),
    todayAttendance: todayAttendance || null,
    leaveBalance,
    myLeaves,
  });
});

const selfCheckIn = asyncHandler(async (req, res) => {
  const emp = await findEmployeeForUser(req.user);
  if (!emp) {
    res.status(404);
    throw new Error('No employee profile linked to your account.');
  }
  const now = new Date();
  const date = todayYMD();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const isLate = now.getHours() > 8 || (now.getHours() === 8 && now.getMinutes() > 30);
  const employeeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.employeeId || 'Employee';

  const doc = await HRAttendance.findOneAndUpdate(
    { employee: emp._id, date },
    {
      $set: {
        employee: emp._id,
        employeeName,
        department: emp.department || '',
        date,
        shift: req.body.shift || 'Full Day',
        status: isLate ? 'late' : 'present',
        checkIn: hhmm,
        recordedBy: req.user?._id || null,
        recordedByName: req.user?.name || employeeName,
      },
    },
    { upsert: true, new: true }
  );
  res.json({ ok: true, attendance: doc });
});

const selfCheckOut = asyncHandler(async (req, res) => {
  const emp = await findEmployeeForUser(req.user);
  if (!emp) {
    res.status(404);
    throw new Error('No employee profile linked to your account.');
  }
  const now = new Date();
  const date = todayYMD();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const employeeName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.employeeId || 'Employee';

  const doc = await HRAttendance.findOneAndUpdate(
    { employee: emp._id, date },
    {
      $set: {
        employee: emp._id,
        employeeName,
        department: emp.department || '',
        date,
        checkOut: hhmm,
        recordedBy: req.user?._id || null,
        recordedByName: req.user?.name || employeeName,
      },
    },
    { upsert: true, new: true }
  );
  res.json({ ok: true, attendance: doc });
});

module.exports = {
  getHROverview,
  getAttendance,
  upsertAttendance,
  bulkMarkAttendance,
  getLeaves,
  createLeave,
  reviewLeave,
  deleteLeave,
  getEmployeeLeaveBalance,
  getPayroll,
  generateMonthlyPayroll,
  updatePayroll,
  deletePayroll,
  getPublicPayslip,
  getOrgUnits,
  createOrgUnit,
  deleteOrgUnit,
  getHRRecords,
  createHRRecord,
  deleteHRRecord,
  getMyHRStatus,
  selfCheckIn,
  selfCheckOut,
};
