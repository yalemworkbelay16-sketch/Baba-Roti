import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Clock,
  CalendarDays,
  Wallet,
  CheckCircle2,
  XCircle,
  Plus,
  RefreshCw,
  Search,
  Printer,
  Trash2,
  Save,
  UserCheck,
  Briefcase,
} from 'lucide-react';
import api from '../api/axios';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import ExportDropdown from '../components/ui/ExportDropdown';

const todayYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const currentYM = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const ETB = (n) => `ETB ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ATT_STATUS = {
  present: { label: 'Present', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  late: { label: 'Late', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  half_day: { label: 'Half Day', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  absent: { label: 'Absent', cls: 'bg-red-50 text-red-700 border-red-200' },
  leave: { label: 'On Leave', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
};

export default function HRManagement() {
  const [tab, setTab] = useState('attendance'); // 'attendance' | 'leaves' | 'payroll' | 'directory'
  const [overview, setOverview] = useState({
    activeEmployees: 0,
    presentToday: 0,
    absentToday: 0,
    onLeaveToday: 0,
    pendingLeaves: 0,
    monthlyPayrollTotal: 0,
  });
  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Attendance state
  const [attDate, setAttDate] = useState(todayYMD);
  const [attendance, setAttendance] = useState([]);
  const [attLoading, setAttLoading] = useState(false);

  // Leave state
  const [leaves, setLeaves] = useState([]);
  const [leaveFilter, setLeaveFilter] = useState('all');
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    employeeId: '',
    leaveType: 'annual',
    startDate: todayYMD(),
    endDate: todayYMD(),
    reason: '',
  });

  // Payroll state
  const [payMonth, setPayMonth] = useState(currentYM);
  const [payrolls, setPayrolls] = useState([]);
  const [serviceChargePool, setServiceChargePool] = useState(0);
  const [payLoading, setPayLoading] = useState(false);
  const [payDrafts, setPayDrafts] = useState({});

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const loadOverview = useCallback(async () => {
    try {
      const { data } = await api.get('/hr/overview', { params: { date: attDate, month: payMonth } });
      setOverview(data || {});
    } catch (_) {}
  }, [attDate, payMonth]);

  const loadEmployees = useCallback(async () => {
    try {
      const { data } = await api.get('/employees', { params: { status: 'active' } });
      setEmployees(Array.isArray(data) ? data : []);
    } catch (_) {
      setEmployees([]);
    }
  }, []);

  const loadAttendance = useCallback(async () => {
    setAttLoading(true);
    try {
      const { data } = await api.get('/hr/attendance', { params: { date: attDate } });
      setAttendance(Array.isArray(data?.records) ? data.records : []);
    } catch (_) {
      setAttendance([]);
    } finally {
      setAttLoading(false);
    }
  }, [attDate]);

  const loadLeaves = useCallback(async () => {
    try {
      const { data } = await api.get('/hr/leaves', { params: { status: leaveFilter } });
      setLeaves(Array.isArray(data) ? data : []);
    } catch (_) {
      setLeaves([]);
    }
  }, [leaveFilter]);

  const loadPayroll = useCallback(async () => {
    setPayLoading(true);
    try {
      const { data } = await api.get('/hr/payroll', { params: { month: payMonth } });
      const list = Array.isArray(data?.records) ? data.records : [];
      setPayrolls(list);
      setServiceChargePool(Number(data?.serviceChargePool || 0));
      const drafts = {};
      list.forEach((p) => {
        drafts[p._id] = {
          serviceChargeShare: p.serviceChargeShare ?? 0,
          overtimePay: p.overtimePay ?? 0,
          bonus: p.bonus ?? 0,
          deductions: p.deductions ?? 0,
          advance: p.advance ?? 0,
        };
      });
      setPayDrafts(drafts);
    } catch (_) {
      setPayrolls([]);
    } finally {
      setPayLoading(false);
    }
  }, [payMonth]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'attendance') loadAttendance();
    else if (tab === 'leaves') loadLeaves();
    else if (tab === 'payroll') loadPayroll();
  }, [tab, loadAttendance, loadLeaves, loadPayroll]);

  const attByEmpId = useMemo(() => {
    const map = new Map();
    attendance.forEach((a) => map.set(String(a.employee), a));
    return map;
  }, [attendance]);

  const handleMarkAttendance = async (emp, updates) => {
    setError('');
    try {
      const existing = attByEmpId.get(String(emp._id));
      const payload = {
        employeeId: emp._id,
        date: attDate,
        shift: updates.shift ?? existing?.shift ?? 'Full Day',
        status: updates.status ?? existing?.status ?? 'present',
        checkIn: updates.checkIn ?? existing?.checkIn ?? '08:00',
        checkOut: updates.checkOut ?? existing?.checkOut ?? '17:00',
      };
      const { data } = await api.post('/hr/attendance', payload);
      setAttendance((prev) => {
        const idx = prev.findIndex((r) => String(r.employee) === String(emp._id));
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = data;
          return copy;
        }
        return [...prev, data];
      });
      loadOverview();
      showToast(`Updated attendance for ${emp.firstName} ${emp.lastName}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update attendance.');
    }
  };

  const handleBulkPresent = async () => {
    setError('');
    try {
      const { data } = await api.post('/hr/attendance/bulk', { date: attDate, status: 'present', shift: 'Full Day' });
      setAttendance(Array.isArray(data?.records) ? data.records : []);
      loadOverview();
      showToast(`Marked ${data?.count || 0} active staff Present for ${attDate}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk attendance update failed.');
    }
  };

  const handleCreateLeave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/hr/leaves', leaveForm);
      setLeaveModalOpen(false);
      setLeaveForm({ employeeId: '', leaveType: 'annual', startDate: todayYMD(), endDate: todayYMD(), reason: '' });
      loadLeaves();
      loadOverview();
      showToast('Leave request submitted.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not submit leave request.');
    }
  };

  const handleReviewLeave = async (id, status) => {
    try {
      await api.put(`/hr/leaves/${id}`, { status });
      loadLeaves();
      loadOverview();
      showToast(`Leave request ${status}.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update leave request.');
    }
  };

  const handleDeleteLeave = async (id) => {
    if (!window.confirm('Delete this leave request?')) return;
    try {
      await api.delete(`/hr/leaves/${id}`);
      loadLeaves();
      loadOverview();
      showToast('Leave request deleted.');
    } catch (_) {}
  };

  const handleGeneratePayroll = async () => {
    setPayLoading(true);
    setError('');
    try {
      const { data } = await api.post('/hr/payroll/generate', { month: payMonth });
      const list = Array.isArray(data?.records) ? data.records : [];
      setPayrolls(list);
      setServiceChargePool(Number(data?.serviceChargePool || 0));
      const drafts = {};
      list.forEach((p) => {
        drafts[p._id] = {
          serviceChargeShare: p.serviceChargeShare ?? 0,
          overtimePay: p.overtimePay ?? 0,
          bonus: p.bonus ?? 0,
          deductions: p.deductions ?? 0,
          advance: p.advance ?? 0,
        };
      });
      setPayDrafts(drafts);
      loadOverview();
      showToast(`Generated payroll for ${payMonth}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate payroll.');
    } finally {
      setPayLoading(false);
    }
  };

  const handleSavePayroll = async (row, nextStatus) => {
    try {
      const draft = payDrafts[row._id] || {};
      const { data } = await api.put(`/hr/payroll/${row._id}`, {
        ...draft,
        status: nextStatus || row.status,
      });
      setPayrolls((prev) => prev.map((p) => (p._id === row._id ? data : p)));
      loadOverview();
      showToast(nextStatus === 'paid' ? `Marked ${row.employeeName} as Paid!` : `Saved payroll for ${row.employeeName}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save payroll.');
    }
  };

  const handlePrintPayslip = (row) => {
    const win = window.open('', '_blank', 'width=780,height=780');
    if (!win) return;
    const slipNo = `PAY-${String(row.month || '').replace('-', '')}-${String(row._id || '').slice(-4).toUpperCase()}`;
    const origin = window.location.origin;
    const payslipUrl = `${origin}/payslip/${row._id}`;
    const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=115x115&data=${encodeURIComponent(payslipUrl)}`;
    const grossEarnings =
      Number(row.baseSalary || 0) +
      Number(row.serviceChargeShare || 0) +
      Number(row.overtimePay || 0) +
      Number(row.bonus || 0);
    const totalDeductions = Number(row.deductions || 0) + Number(row.advance || 0);

    win.document.write(`
      <html><head><title>Salary Payment Slip - ${row.employeeName}</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: 'Segoe UI', Arial, sans-serif; padding: 28px; color: #0f172a; background: #f8fafc; margin: 0; }
        .sheet { max-width: 700px; margin: 0 auto; background: #ffffff; border-radius: 18px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 10px 30px rgba(15,23,42,0.08); }
        .hero { background: linear-gradient(135deg, #271406 0%, #3b1f0b 60%, #1f1005 100%); color: #ffffff; padding: 22px 28px; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
        .brand { display: flex; align-items: center; gap: 14px; }
        .brand img { width: 54px; height: 54px; border-radius: 50%; object-fit: cover; border: 2px solid #fbbf24; background: #ffffff; }
        .brand h2 { margin: 0; font-size: 21px; font-weight: 900; color: #fef3c7; }
        .brand p { margin: 2px 0 0; font-size: 11.5px; color: #fcd34d; }
        .title-box { text-align: right; }
        .badge { display: inline-block; background: rgba(16,185,129,0.2); border: 1px solid rgba(52,211,153,0.6); color: #a7f3d0; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 999px; letter-spacing: 0.6px; }
        .title-box p { margin: 6px 0 0; font-size: 14px; font-weight: 800; color: #fde68a; font-family: monospace; }
        .accent-bar { height: 5px; background: linear-gradient(90deg, #f59e0b, #10b981, #f59e0b); }
        .content { padding: 24px 28px; }
        .meta { display: flex; justify-content: space-between; gap: 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 18px; margin-bottom: 20px; font-size: 12.5px; }
        .meta h4 { margin: 0 0 6px; font-size: 10px; font-weight: 800; color: #64748b; letter-spacing: 0.7px; text-transform: uppercase; }
        .meta p { margin: 2px 0; color: #334155; }
        .meta strong { color: #0f172a; }
        .meta-right { text-align: right; }
        table { width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
        th { background: #f1f5f9; color: #475569; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; padding: 10px 14px; text-align: left; }
        td { border-top: 1px solid #e2e8f0; padding: 10px 14px; font-size: 13px; color: #0f172a; }
        .earn { color: #047857; font-weight: 600; }
        .ded { color: #be123c; font-weight: 600; }
        .right { text-align: right; }
        .bottom-grid { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; margin-top: 20px; }
        .qr-box { display: flex; align-items: center; gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 12px; }
        .qr-box img { width: 86px; height: 86px; border-radius: 6px; border: 1px solid #cbd5e1; background: #ffffff; }
        .qr-box div { font-size: 11px; color: #475569; line-height: 1.4; max-width: 170px; }
        .qr-box strong { color: #0f172a; display: block; margin-bottom: 2px; font-size: 11.5px; }
        .summary { width: 270px; font-size: 12.5px; }
        .summary-row { display: flex; justify-content: space-between; padding: 4px 0; color: #64748b; }
        .net-box { margin-top: 8px; background: linear-gradient(135deg, #059669, #0d9488); color: #ffffff; border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; }
        .net-box span { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #d1fae5; }
        .net-box strong { font-size: 18px; font-weight: 900; }
        .footer { margin-top: 22px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; font-style: italic; color: #64748b; text-align: center; }
        @media print { body { background: #ffffff; padding: 0; } .sheet { box-shadow: none; border: none; } }
      </style></head><body>
        <div class="sheet">
          <div class="hero">
            <div class="brand">
              <img src="${origin}/logo.png" onerror="this.style.display='none'" alt="Baba Roti Café" />
              <div>
                <h2>Baba Roti Café</h2>
                <p>Addis Ababa, Ethiopia &bull; HR &amp; Payroll Department</p>
              </div>
            </div>
            <div class="title-box">
              <span class="badge">SALARY PAYMENT SLIP</span>
              <p>${slipNo}</p>
            </div>
          </div>
          <div class="accent-bar"></div>
          <div class="content">
            <div class="meta">
              <div>
                <h4>Paid To (Employee)</h4>
                <p>Name: <strong>${row.employeeName}</strong></p>
                <p>Department: <strong>${row.department || '—'}</strong></p>
                <p>Position: <strong>${row.position || '—'}</strong></p>
              </div>
              <div class="meta-right">
                <h4>Payslip Details</h4>
                <p>Slip No.: <strong>${slipNo}</strong></p>
                <p>Pay Month: <strong>${row.month}</strong></p>
                <p>Date: <strong>${new Date().toLocaleDateString()}</strong></p>
                <p>Status: <strong>${String(row.status || 'draft').toUpperCase()}</strong></p>
              </div>
            </div>
            <table>
              <thead>
                <tr><th>Description</th><th class="right">Amount</th></tr>
              </thead>
              <tbody>
                <tr><td>Base Salary</td><td class="right"><strong>${Number(row.baseSalary || 0).toFixed(2)} ETB</strong></td></tr>
                <tr><td class="earn">Service Charge Share (+)</td><td class="right earn">+${Number(row.serviceChargeShare || 0).toFixed(2)} ETB</td></tr>
                <tr><td class="earn">Overtime Pay (+)</td><td class="right earn">+${Number(row.overtimePay || 0).toFixed(2)} ETB</td></tr>
                <tr><td class="earn">Bonus (+)</td><td class="right earn">+${Number(row.bonus || 0).toFixed(2)} ETB</td></tr>
                <tr><td class="ded">Deductions (-)</td><td class="right ded">-${Number(row.deductions || 0).toFixed(2)} ETB</td></tr>
                <tr><td class="ded">Salary Advance (-)</td><td class="right ded">-${Number(row.advance || 0).toFixed(2)} ETB</td></tr>
              </tbody>
            </table>
            <div class="bottom-grid">
              <div class="qr-box">
                <img src="${qrImgUrl}" alt="Verify Electronic Payslip QR" />
                <div>
                  <strong>Scan for Electronic Slip</strong>
                  Scan this QR code with any phone camera to view &amp; verify this official payslip online.
                </div>
              </div>
              <div class="summary">
                <div class="summary-row"><span>Gross Earnings</span><span>${grossEarnings.toFixed(2)} ETB</span></div>
                <div class="summary-row"><span>Total Deductions</span><span>-${totalDeductions.toFixed(2)} ETB</span></div>
                <div class="net-box">
                  <span>Net Salary Paid</span>
                  <strong>${Number(row.netPay || 0).toFixed(2)} ETB</strong>
                </div>
              </div>
            </div>
            <div class="footer">
              Thank you for your dedication to Baba Roti Café. This salary payment slip was generated electronically and is valid without a signature.
            </div>
          </div>
        </div>
        <script>window.onload = function() { setTimeout(function() { window.print(); }, 350); };</script>
      </body></html>
    `);
    win.document.close();
  };

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) =>
      `${e.firstName || ''} ${e.lastName || ''} ${e.department || ''} ${e.position || ''} ${e.phone || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [employees, search]);

  const payrollExportData = useMemo(
    () =>
      payrolls.map((p) => ({
        Employee: p.employeeName,
        Department: p.department || '—',
        Position: p.position || '—',
        Month: p.month,
        'Base Salary': Number(p.baseSalary || 0).toFixed(2),
        'Service Charge': Number(p.serviceChargeShare || 0).toFixed(2),
        Overtime: Number(p.overtimePay || 0).toFixed(2),
        Bonus: Number(p.bonus || 0).toFixed(2),
        Deductions: Number(p.deductions || 0).toFixed(2),
        Advance: Number(p.advance || 0).toFixed(2),
        'Net Pay': Number(p.netPay || 0).toFixed(2),
        Status: String(p.status || '').toUpperCase(),
      })),
    [payrolls]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-ink-900 flex items-center gap-2">
            <Briefcase size={22} className="text-blue-600" />
            Human Resource Management (HR)
          </h1>
          <p className="text-xs sm:text-sm text-ink-500">
            Attendance &amp; shifts, leave approvals, monthly payroll, and staff directory
          </p>
        </div>
        <Link
          to="/employees"
          className="inline-flex items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-3.5 py-2 text-xs font-bold text-ink-700 hover:bg-ink-50 shadow-2xs self-start sm:self-auto"
        >
          <Users size={14} /> Manage Employee Profiles
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-ink-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase text-ink-400">Active Staff</p>
          <p className="mt-1 text-2xl font-black text-ink-900">{overview.activeEmployees ?? employees.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase text-emerald-700">Present Today</p>
          <p className="mt-1 text-2xl font-black text-emerald-800">{overview.presentToday ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase text-amber-700">Pending Leaves</p>
          <p className="mt-1 text-2xl font-black text-amber-800">{overview.pendingLeaves ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase text-blue-700">Payroll ({payMonth})</p>
          <p className="mt-1 text-xl sm:text-2xl font-black text-blue-900">{ETB(overview.monthlyPayrollTotal)}</p>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={16} /> {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 pb-2">
        {[
          { id: 'attendance', label: 'Attendance & Shifts', icon: Clock },
          { id: 'leaves', label: `Leave Requests (${overview.pendingLeaves || 0})`, icon: CalendarDays },
          { id: 'payroll', label: 'Payroll & Payslips', icon: Wallet },
          { id: 'directory', label: 'Staff Directory', icon: Users },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                active
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-ink-600 border border-ink-200 hover:bg-ink-50'
              }`}
            >
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ATTENDANCE */}
      {tab === 'attendance' && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-ink-100">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs font-bold text-ink-800"
              />
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search staff..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-ink-200"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={loadAttendance} disabled={attLoading}>
                <RefreshCw size={14} className={attLoading ? 'animate-spin' : ''} /> Refresh
              </Button>
              <Button type="button" onClick={handleBulkPresent}>
                <UserCheck size={14} /> Mark All Present
              </Button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-ink-200 text-ink-500 uppercase text-[11px]">
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Shift</th>
                  <th className="py-2.5 px-3">Check In</th>
                  <th className="py-2.5 px-3">Check Out</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {filteredEmployees.map((emp) => {
                  const rec = attByEmpId.get(String(emp._id));
                  const status = rec?.status || '';
                  const meta = ATT_STATUS[status];
                  return (
                    <tr key={emp._id} className="hover:bg-ink-50/50">
                      <td className="py-2.5 px-3 font-bold text-ink-900">
                        {emp.firstName} {emp.lastName}
                      </td>
                      <td className="py-2.5 px-3 text-ink-600">{emp.department || '—'}</td>
                      <td className="py-2.5 px-3">
                        <select
                          value={rec?.shift || 'Full Day'}
                          onChange={(e) => handleMarkAttendance(emp, { shift: e.target.value })}
                          className="rounded-lg border border-ink-200 px-2 py-1 text-xs font-semibold"
                        >
                          <option value="Full Day">Full Day</option>
                          <option value="Morning">Morning</option>
                          <option value="Afternoon">Afternoon</option>
                          <option value="Evening">Evening</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="time"
                          value={rec?.checkIn || '08:00'}
                          onChange={(e) => handleMarkAttendance(emp, { checkIn: e.target.value })}
                          className="rounded-lg border border-ink-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="time"
                          value={rec?.checkOut || '17:00'}
                          onChange={(e) => handleMarkAttendance(emp, { checkOut: e.target.value })}
                          className="rounded-lg border border-ink-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {Object.entries(ATT_STATUS).map(([k, m]) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => handleMarkAttendance(emp, { status: k })}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                status === k ? m.cls : 'bg-white text-ink-500 border-ink-200 hover:bg-ink-50'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                          {meta && <span className="sr-only">{meta.label}</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 2: LEAVE REQUESTS */}
      {tab === 'leaves' && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-ink-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {['all', 'pending', 'approved', 'rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setLeaveFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize border cursor-pointer ${
                    leaveFilter === st
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-ink-600 border-ink-200 hover:bg-ink-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <Button type="button" onClick={() => setLeaveModalOpen(true)}>
              <Plus size={14} /> Request Leave
            </Button>
          </div>

          <div className="mt-4 space-y-3">
            {leaves.length === 0 ? (
              <p className="text-center text-sm text-ink-400 py-8">No leave requests found.</p>
            ) : (
              leaves.map((lv) => (
                <div
                  key={lv._id}
                  className="rounded-xl border border-ink-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-ink-900">{lv.employeeName}</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 capitalize">
                        {lv.leaveType}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold border capitalize ${
                          lv.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : lv.status === 'rejected'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {lv.status}
                      </span>
                    </div>
                    <p className="text-xs text-ink-500 mt-1">
                      <strong>{lv.startDate}</strong> → <strong>{lv.endDate}</strong> ({lv.days} day{lv.days > 1 ? 's' : ''})
                      {lv.reason ? ` — ${lv.reason}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {lv.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReviewLeave(lv._id, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 size={13} /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewLeave(lv._id, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold hover:bg-red-100 cursor-pointer"
                        >
                          <XCircle size={13} /> Reject
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteLeave(lv._id)}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* TAB 3: PAYROLL */}
      {tab === 'payroll' && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-ink-100">
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={payMonth}
                onChange={(e) => setPayMonth(e.target.value)}
                className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs font-bold text-ink-800"
              />
              <Button type="button" onClick={handleGeneratePayroll} disabled={payLoading}>
                <RefreshCw size={14} className={payLoading ? 'animate-spin' : ''} /> Generate Monthly Payroll
              </Button>
              <span className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-bold text-amber-900">
                Service Charge Pool ({payMonth}): {ETB(serviceChargePool)}
              </span>
            </div>
            <ExportDropdown
              data={payrollExportData}
              fileName={`hr_payroll_${payMonth}`}
              pdfTitle={`Baba Roti Payroll Report (${payMonth})`}
              pdfColumns={[
                { header: 'Employee', accessor: 'Employee' },
                { header: 'Dept', accessor: 'Department' },
                { header: 'Base', accessor: 'Base Salary', align: 'right' },
                { header: 'Svc Chg', accessor: 'Service Charge', align: 'right' },
                { header: 'OT', accessor: 'Overtime', align: 'right' },
                { header: 'Bonus', accessor: 'Bonus', align: 'right' },
                { header: 'Deductions', accessor: 'Deductions', align: 'right' },
                { header: 'Net Pay', accessor: 'Net Pay', align: 'right' },
                { header: 'Status', accessor: 'Status', align: 'center' },
              ]}
            />
          </div>

          <div className="mt-4 overflow-x-auto">
            {payrolls.length === 0 ? (
              <p className="text-center text-sm text-ink-400 py-8">
                No payroll generated for {payMonth} yet. Click <strong>Generate Monthly Payroll</strong>.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-ink-200 text-ink-500 uppercase text-[11px]">
                    <th className="py-2.5 px-2">Employee</th>
                    <th className="py-2.5 px-2">Base</th>
                    <th className="py-2.5 px-2">Service Chg</th>
                    <th className="py-2.5 px-2">Overtime</th>
                    <th className="py-2.5 px-2">Bonus</th>
                    <th className="py-2.5 px-2">Deductions</th>
                    <th className="py-2.5 px-2">Advance</th>
                    <th className="py-2.5 px-2">Net Pay</th>
                    <th className="py-2.5 px-2">Status</th>
                    <th className="py-2.5 px-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {payrolls.map((row) => {
                    const d = payDrafts[row._id] || {};
                    const liveNet = Math.max(
                      0,
                      Number(row.baseSalary || 0) +
                        Number(d.serviceChargeShare || 0) +
                        Number(d.overtimePay || 0) +
                        Number(d.bonus || 0) -
                        Number(d.deductions || 0) -
                        Number(d.advance || 0)
                    );
                    return (
                      <tr key={row._id} className="hover:bg-ink-50/50">
                        <td className="py-2.5 px-2 font-bold text-ink-900">
                          {row.employeeName}
                          <div className="text-[10px] font-normal text-ink-400">{row.department || row.position || ''}</div>
                        </td>
                        <td className="py-2.5 px-2 font-semibold">{Number(row.baseSalary || 0).toFixed(0)}</td>
                        {['serviceChargeShare', 'overtimePay', 'bonus', 'deductions', 'advance'].map((field) => (
                          <td key={field} className="py-2.5 px-2">
                            <input
                              type="number"
                              min="0"
                              value={d[field] ?? 0}
                              onChange={(e) =>
                                setPayDrafts((prev) => ({
                                  ...prev,
                                  [row._id]: { ...prev[row._id], [field]: e.target.value },
                                }))
                              }
                              className="w-20 rounded-lg border border-ink-200 px-2 py-1 text-xs"
                            />
                          </td>
                        ))}
                        <td className="py-2.5 px-2 font-black text-emerald-700">{ETB(liveNet)}</td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              row.status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : row.status === 'approved'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSavePayroll(row)}
                              className="p-1.5 rounded-lg border border-ink-200 hover:bg-ink-50 text-ink-700 cursor-pointer"
                              title="Save"
                            >
                              <Save size={13} />
                            </button>
                            {row.status !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => handleSavePayroll(row, 'paid')}
                                className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 cursor-pointer"
                              >
                                Mark Paid
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handlePrintPayslip(row)}
                              className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                              title="Print Payslip"
                            >
                              <Printer size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      )}

      {/* TAB 4: STAFF DIRECTORY */}
      {tab === 'directory' && (
        <Card>
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-ink-100">
            <div className="relative w-full max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff directory..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-ink-200"
              />
            </div>
            <Link to="/employees" className="text-xs font-bold text-blue-600 hover:underline">
              Edit in Employees →
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredEmployees.map((emp) => (
              <div key={emp._id} className="rounded-xl border border-ink-200 p-3.5 bg-white space-y-1">
                <p className="font-bold text-sm text-ink-900">
                  {emp.firstName} {emp.lastName}
                </p>
                <p className="text-xs text-ink-500">
                  {emp.position || 'Staff'} &bull; {emp.department || 'General'}
                </p>
                <p className="text-xs text-ink-600">📱 {emp.phone || '—'}</p>
                <p className="text-xs font-bold text-emerald-700">Base Salary: {ETB(emp.salary || 0)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* LEAVE REQUEST MODAL */}
      {leaveModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setLeaveModalOpen(false)}
        >
          <form
            onSubmit={handleCreateLeave}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-5 w-full max-w-md space-y-3.5 shadow-xl"
          >
            <h3 className="text-base font-bold text-ink-900">New Leave Request</h3>
            <div>
              <label className="block text-xs font-bold text-ink-600 mb-1">Employee *</label>
              <select
                required
                value={leaveForm.employeeId}
                onChange={(e) => setLeaveForm((f) => ({ ...f, employeeId: e.target.value }))}
                className="w-full rounded-xl border border-ink-200 px-3 py-2 text-xs font-semibold"
              >
                <option value="">Select Employee...</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.firstName} {e.lastName} ({e.department || 'General'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-ink-600 mb-1">Leave Type</label>
              <select
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm((f) => ({ ...f, leaveType: e.target.value }))}
                className="w-full rounded-xl border border-ink-200 px-3 py-2 text-xs font-semibold"
              >
                <option value="annual">Annual Leave</option>
                <option value="sick">Sick Leave</option>
                <option value="emergency">Emergency Leave</option>
                <option value="unpaid">Unpaid Leave</option>
                <option value="maternity">Maternity Leave</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-ink-600 mb-1">Start Date *</label>
                <input
                  type="date"
                  required
                  value={leaveForm.startDate}
                  onChange={(e) => setLeaveForm((f) => ({ ...f, startDate: e.target.value }))}
                  className="w-full rounded-xl border border-ink-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-600 mb-1">End Date *</label>
                <input
                  type="date"
                  required
                  value={leaveForm.endDate}
                  onChange={(e) => setLeaveForm((f) => ({ ...f, endDate: e.target.value }))}
                  className="w-full rounded-xl border border-ink-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-ink-600 mb-1">Reason</label>
              <textarea
                rows={2}
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Optional reason..."
                className="w-full rounded-xl border border-ink-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setLeaveModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Submit Leave</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
