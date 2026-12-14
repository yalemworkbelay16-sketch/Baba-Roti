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
  Upload,
  FileText,
  Pencil,
  ExternalLink,
  Building2,
  Award,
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
  const [myStatus, setMyStatus] = useState(null);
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
  const [selectedLeaveBalance, setSelectedLeaveBalance] = useState(null);

  useEffect(() => {
    if (!leaveModalOpen || !leaveForm.employeeId) {
      setSelectedLeaveBalance(null);
      return;
    }
    api
      .get(`/hr/leave-balance/${leaveForm.employeeId}`)
      .then((res) => setSelectedLeaveBalance(res.data?.balance || null))
      .catch(() => setSelectedLeaveBalance(null));
  }, [leaveModalOpen, leaveForm.employeeId]);

  const requestedLeaveDays = useMemo(() => {
    if (!leaveForm.startDate || !leaveForm.endDate) return 1;
    const s = new Date(leaveForm.startDate);
    const e = new Date(leaveForm.endDate);
    const diff = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
    return Number.isFinite(diff) && diff > 0 ? diff : 1;
  }, [leaveForm.startDate, leaveForm.endDate]);

  const leaveBalanceExceeded = useMemo(() => {
    if (!selectedLeaveBalance) return false;
    if (!['annual', 'sick', 'emergency'].includes(leaveForm.leaveType)) return false;
    const rem = selectedLeaveBalance[leaveForm.leaveType]?.remaining ?? 0;
    return requestedLeaveDays > rem;
  }, [selectedLeaveBalance, leaveForm.leaveType, requestedLeaveDays]);

  // Payroll state
  const [payMode, setPayMode] = useState('month'); // 'month' | 'range'
  const [payMonth, setPayMonth] = useState(currentYM);
  const [payStartDate, setPayStartDate] = useState(() => `${currentYM()}-01`);
  const [payEndDate, setPayEndDate] = useState(todayYMD);
  const [payrolls, setPayrolls] = useState([]);
  const [serviceChargePool, setServiceChargePool] = useState(0);
  const [payLoading, setPayLoading] = useState(false);
  const [payDrafts, setPayDrafts] = useState({});

  // Employee Registration / Edit Modal (International HR Standard)
  const emptyEmpForm = {
    employeeId: '',
    firstName: '',
    lastName: '',
    gender: '',
    dateOfBirth: '',
    nationalId: '',
    phone: '',
    email: '',
    address: '',
    department: 'Kitchen',
    position: '',
    employmentType: 'Full-Time',
    hireDate: todayYMD(),
    salary: '',
    bankName: '',
    bankAccount: '',
    status: 'active',
    photoUrl: '',
    emergencyContact: { name: '', relationship: '', phone: '' },
    documents: [],
  };
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmpId, setEditingEmpId] = useState(null);
  const [empForm, setEmpForm] = useState(emptyEmpForm);
  const [empSaving, setEmpSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [docUploading, setDocUploading] = useState(false);

  const handleUploadProfilePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = data?.url || data?.filePath || data?.path;
      if (url) {
        setEmpForm((f) => ({ ...f, photoUrl: url }));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Profile photo upload failed.');
    } finally {
      setPhotoUploading(false);
      e.target.value = '';
    }
  };
  const [docTypeToUpload, setDocTypeToUpload] = useState('Education / Learning');

  const openCreateEmployee = () => {
    setEditingEmpId(null);
    setEmpForm(emptyEmpForm);
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp) => {
    setEditingEmpId(emp._id);
    setEmpForm({
      employeeId: emp.employeeId || '',
      firstName: emp.firstName || '',
      lastName: emp.lastName || '',
      gender: emp.gender || '',
      dateOfBirth: emp.dateOfBirth ? String(emp.dateOfBirth).slice(0, 10) : '',
      nationalId: emp.nationalId || '',
      phone: emp.phone || '',
      email: emp.email || '',
      address: emp.address || '',
      department: emp.department || 'Kitchen',
      position: emp.position || '',
      employmentType: emp.employmentType || 'Full-Time',
      hireDate: emp.hireDate ? String(emp.hireDate).slice(0, 10) : todayYMD(),
      salary: emp.salary ?? '',
      bankName: emp.bankName || '',
      bankAccount: emp.bankAccount || '',
      status: emp.status || 'active',
      photoUrl: emp.photoUrl || '',
      emergencyContact: {
        name: emp.emergencyContact?.name || '',
        relationship: emp.emergencyContact?.relationship || '',
        phone: emp.emergencyContact?.phone || '',
      },
      documents: Array.isArray(emp.documents) ? emp.documents : [],
    });
    setEmpModalOpen(true);
  };

  const handleUploadHrDoc = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = data?.url || data?.filePath || data?.path;
      if (url) {
        setEmpForm((f) => ({
          ...f,
          documents: [
            ...(f.documents || []),
            { docType: docTypeToUpload, title: file.name, url, uploadedAt: new Date().toISOString() },
          ],
        }));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Document upload failed.');
    } finally {
      setDocUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveEmployee = async (e) => {
    e.preventDefault();
    setEmpSaving(true);
    setError('');
    try {
      const payload = {
        ...empForm,
        salary: Number(empForm.salary) || 0,
      };
      if (editingEmpId) {
        await api.put(`/employees/${editingEmpId}`, payload);
        showToast(`Updated ${empForm.firstName} ${empForm.lastName}`);
      } else {
        await api.post('/employees', payload);
        showToast(`Registered ${empForm.firstName} ${empForm.lastName}`);
      }
      setEmpModalOpen(false);
      loadEmployees();
      loadOverview();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save employee.');
    } finally {
      setEmpSaving(false);
    }
  };

  // Organization Hierarchy state
  const [orgUnits, setOrgUnits] = useState([]);
  const [orgForm, setOrgForm] = useState({ unitType: 'Department', name: '', code: '', parentName: '', headName: '', location: '' });

  // Performance, Training, Disciplinary & Safety Records state
  const [hrRecords, setHrRecords] = useState([]);
  const [recordFilter, setRecordFilter] = useState('all');
  const [recordForm, setRecordForm] = useState({ recordType: 'performance', employeeId: '', title: '', rating: 5, effectiveDate: todayYMD(), notes: '' });

  const loadOrgUnits = useCallback(async () => {
    try {
      const { data } = await api.get('/hr/org-units');
      setOrgUnits(Array.isArray(data) ? data : []);
    } catch (_) {
      setOrgUnits([]);
    }
  }, []);

  const loadHRRecords = useCallback(async () => {
    try {
      const { data } = await api.get('/hr/records', { params: { recordType: recordFilter } });
      setHrRecords(Array.isArray(data) ? data : []);
    } catch (_) {
      setHrRecords([]);
    }
  }, [recordFilter]);

  const handleCreateOrgUnit = async (e) => {
    e.preventDefault();
    if (!orgForm.name.trim()) return;
    try {
      await api.post('/hr/org-units', orgForm);
      setOrgForm({ unitType: 'Department', name: '', code: '', parentName: '', headName: '', location: '' });
      loadOrgUnits();
      showToast('Organization unit added.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add organization unit.');
    }
  };

  const handleDeleteOrgUnit = async (id) => {
    if (!window.confirm('Delete this organization unit?')) return;
    try {
      await api.delete(`/hr/org-units/${id}`);
      loadOrgUnits();
    } catch (_) {}
  };

  const handleCreateHRRecord = async (e) => {
    e.preventDefault();
    if (!recordForm.employeeId || !recordForm.title.trim()) return;
    try {
      await api.post('/hr/records', recordForm);
      setRecordForm({ recordType: 'performance', employeeId: '', title: '', rating: 5, effectiveDate: todayYMD(), notes: '' });
      loadHRRecords();
      showToast('HR record saved.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save HR record.');
    }
  };

  const handleDeleteHRRecord = async (id) => {
    if (!window.confirm('Delete this HR record?')) return;
    try {
      await api.delete(`/hr/records/${id}`);
      loadHRRecords();
    } catch (_) {}
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const loadOverview = useCallback(async () => {
    try {
      const [ovRes, myRes] = await Promise.all([
        api.get('/hr/overview', { params: { date: attDate, month: payMonth } }),
        api.get('/hr/my-status'),
      ]);
      setOverview(ovRes.data || {});
      setMyStatus(myRes.data || null);
    } catch (_) {}
  }, [attDate, payMonth]);

  const handleSelfCheckIn = async () => {
    try {
      const { data } = await api.post('/hr/self-checkin', { shift: 'Full Day' });
      showToast(`Checked in at ${data?.attendance?.checkIn || 'now'}!`);
      loadOverview();
      if (tab === 'attendance') loadAttendance();
    } catch (err) {
      setError(err.response?.data?.message || 'Check-in failed.');
    }
  };

  const handleSelfCheckOut = async () => {
    try {
      const { data } = await api.post('/hr/self-checkout');
      showToast(`Checked out at ${data?.attendance?.checkOut || 'now'}!`);
      loadOverview();
      if (tab === 'attendance') loadAttendance();
    } catch (err) {
      setError(err.response?.data?.message || 'Check-out failed.');
    }
  };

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
      const params = payMode === 'range'
        ? { startDate: payStartDate, endDate: payEndDate }
        : { month: payMonth };
      const { data } = await api.get('/hr/payroll', { params });
      const list = Array.isArray(data?.records) ? data.records : [];
      setPayrolls(list);
      setServiceChargePool(Number(data?.serviceChargePool || 0));
      const drafts = {};
      list.forEach((p) => {
        drafts[p._id] = {
          baseSalary: p.baseSalary ?? 0,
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
  }, [payMode, payMonth, payStartDate, payEndDate]);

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
    else if (tab === 'organization') loadOrgUnits();
    else if (tab === 'records') loadHRRecords();
  }, [tab, loadAttendance, loadLeaves, loadPayroll, loadOrgUnits, loadHRRecords]);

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
      const body = payMode === 'range'
        ? { startDate: payStartDate, endDate: payEndDate }
        : { month: payMonth };
      const { data } = await api.post('/hr/payroll/generate', body);
      const list = Array.isArray(data?.records) ? data.records : [];
      setPayrolls(list);
      setServiceChargePool(Number(data?.serviceChargePool || 0));
      const drafts = {};
      list.forEach((p) => {
        drafts[p._id] = {
          baseSalary: p.baseSalary ?? 0,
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
        <button
          type="button"
          onClick={openCreateEmployee}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs self-start sm:self-auto cursor-pointer"
        >
          <Plus size={15} /> Register New Employee
        </button>
      </div>

      {/* Self-Service My Leave Balance & Check-In / Check-Out Bar */}
      {myStatus?.employee && (
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-white to-emerald-50 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
          <div className="space-y-1">
            <p className="text-xs font-black text-ink-900">
              My HR Status — {myStatus.employee.firstName} {myStatus.employee.lastName}
            </p>
            {myStatus.leaveBalance && (
              <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Annual: {myStatus.leaveBalance.annual.remaining}/{myStatus.leaveBalance.annual.entitled}d left
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
                  Sick: {myStatus.leaveBalance.sick.remaining}/{myStatus.leaveBalance.sick.entitled}d left
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  Emergency: {myStatus.leaveBalance.emergency.remaining}/{myStatus.leaveBalance.emergency.entitled}d left
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!myStatus.checkedIn ? (
              <Button type="button" onClick={handleSelfCheckIn}>
                <Clock size={14} /> Check In Now
              </Button>
            ) : (
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                ✓ In: {myStatus.todayAttendance?.checkIn}
              </span>
            )}
            {myStatus.checkedIn && (
              <Button type="button" variant="outline" onClick={handleSelfCheckOut}>
                <Clock size={14} /> {myStatus.checkedOut ? `Out: ${myStatus.todayAttendance?.checkOut}` : 'Check Out'}
              </Button>
            )}
          </div>
        </div>
      )}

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
          { id: 'directory', label: 'Staff & Onboarding', icon: Users },
          { id: 'organization', label: 'Organization Hierarchy', icon: Building2 },
          { id: 'records', label: 'Performance, Training & Safety', icon: Award },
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
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-ink-200 bg-ink-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setPayMode('month')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${payMode === 'month' ? 'bg-blue-600 text-white' : 'text-ink-600'}`}
                >
                  Month
                </button>
                <button
                  type="button"
                  onClick={() => setPayMode('range')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${payMode === 'range' ? 'bg-blue-600 text-white' : 'text-ink-600'}`}
                >
                  Date Range
                </button>
              </div>

              {payMode === 'month' ? (
                <div className="flex items-center gap-1.5">
                  <select
                    value={payMonth.split('-')[1] || '01'}
                    onChange={(e) => setPayMonth(`${payMonth.split('-')[0] || new Date().getFullYear()}-${e.target.value}`)}
                    className="rounded-xl border border-ink-200 px-2.5 py-1.5 text-xs font-bold text-ink-800 bg-white"
                  >
                    {['January','February','March','April','May','June','July','August','September','October','November','December'].map((mName, idx) => (
                      <option key={mName} value={String(idx + 1).padStart(2, '0')}>{mName}</option>
                    ))}
                  </select>
                  <select
                    value={payMonth.split('-')[0] || String(new Date().getFullYear())}
                    onChange={(e) => setPayMonth(`${e.target.value}-${payMonth.split('-')[1] || '01'}`)}
                    className="rounded-xl border border-ink-200 px-2.5 py-1.5 text-xs font-bold text-ink-800 bg-white"
                  >
                    {[2024, 2025, 2026, 2027, 2028].map((yr) => (
                      <option key={yr} value={String(yr)}>{yr}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="date"
                    value={payStartDate}
                    onChange={(e) => setPayStartDate(e.target.value)}
                    className="rounded-xl border border-ink-200 px-2.5 py-1.5 text-xs font-bold text-ink-800 bg-white"
                  />
                  <span className="text-xs font-bold text-ink-400">→</span>
                  <input
                    type="date"
                    value={payEndDate}
                    onChange={(e) => setPayEndDate(e.target.value)}
                    className="rounded-xl border border-ink-200 px-2.5 py-1.5 text-xs font-bold text-ink-800 bg-white"
                  />
                </div>
              )}

              <Button type="button" onClick={handleGeneratePayroll} disabled={payLoading}>
                <RefreshCw size={14} className={payLoading ? 'animate-spin' : ''} /> Generate Payroll
              </Button>
              <span className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-bold text-amber-900">
                Service Charge Pool ({payMode === 'range' ? `${payStartDate} to ${payEndDate}` : payMonth}): {ETB(serviceChargePool)}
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
                      Number(d.baseSalary ?? row.baseSalary ?? 0) +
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
                        {['baseSalary', 'serviceChargeShare', 'overtimePay', 'bonus', 'deductions', 'advance'].map((field) => (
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
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-ink-100">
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
            <Button type="button" onClick={openCreateEmployee}>
              <Plus size={14} /> Register New Employee
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredEmployees.map((emp) => (
              <div key={emp._id} className="rounded-xl border border-ink-200 p-3.5 bg-white space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {emp.photoUrl ? (
                      <img src={emp.photoUrl} alt={emp.firstName} className="h-10 w-10 rounded-full object-cover border border-ink-200 shrink-0" />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-blue-50 text-blue-700 font-black text-xs flex items-center justify-center border border-blue-200 shrink-0">
                        {(emp.firstName?.[0] || '') + (emp.lastName?.[0] || '')}
                      </div>
                    )}
                    <div>
                      <p className="font-bold text-sm text-ink-900">
                        {emp.firstName} {emp.lastName}
                      </p>
                      <p className="text-xs text-ink-500">
                        {emp.position || 'Staff'} &bull; {emp.department || 'General'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditEmployee(emp)}
                    className="p-1.5 rounded-lg border border-ink-200 text-ink-600 hover:bg-ink-50 cursor-pointer"
                    title="Edit & Documents"
                  >
                    <Pencil size={13} />
                  </button>
                </div>
                <p className="text-xs text-ink-600">📱 {emp.phone || '—'} &bull; {emp.employmentType || 'Full-Time'}</p>
                <p className="text-xs font-bold text-emerald-700">Base Salary: {ETB(emp.salary || 0)}</p>
                {Array.isArray(emp.documents) && emp.documents.length > 0 && (
                  <div className="pt-1.5 border-t border-ink-100 flex flex-wrap gap-1.5">
                    {emp.documents.map((d, i) => (
                      <a
                        key={i}
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold hover:bg-blue-100"
                      >
                        <FileText size={10} /> {d.docType} <ExternalLink size={9} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* TAB 5: ORGANIZATION HIERARCHY */}
      {tab === 'organization' && (
        <Card>
          <div className="pb-4 border-b border-ink-100">
            <h2 className="text-base font-bold text-ink-900">Organization &amp; Position Hierarchy</h2>
            <p className="text-xs text-ink-500">
              Organization → Branch → Department → Position structure
            </p>
          </div>
          <form onSubmit={handleCreateOrgUnit} className="mt-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 bg-ink-50/70 p-3.5 rounded-xl border border-ink-200">
            <select value={orgForm.unitType} onChange={(e) => setOrgForm((f) => ({ ...f, unitType: e.target.value }))} className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs font-bold bg-white">
              <option value="Organization">Organization</option>
              <option value="Branch">Branch</option>
              <option value="Department">Department</option>
              <option value="Position">Position</option>
            </select>
            <input type="text" required value={orgForm.name} onChange={(e) => setOrgForm((f) => ({ ...f, name: e.target.value }))} placeholder="Name (e.g. Kitchen, Bole Branch)" className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs bg-white" />
            <input type="text" value={orgForm.code} onChange={(e) => setOrgForm((f) => ({ ...f, code: e.target.value }))} placeholder="Code (e.g. DEPT-01)" className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs bg-white" />
            <input type="text" value={orgForm.parentName} onChange={(e) => setOrgForm((f) => ({ ...f, parentName: e.target.value }))} placeholder="Parent Unit" className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs bg-white" />
            <input type="text" value={orgForm.headName} onChange={(e) => setOrgForm((f) => ({ ...f, headName: e.target.value }))} placeholder="Head / Manager" className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs bg-white" />
            <Button type="submit"><Plus size={14} /> Add Unit</Button>
          </form>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {orgUnits.length === 0 ? (
              <p className="col-span-full text-center text-sm text-ink-400 py-8">
                No custom organization units added yet. Use the form above to add Branches, Departments, or Positions.
              </p>
            ) : (
              orgUnits.map((u) => (
                <div key={u._id} className="rounded-xl border border-ink-200 p-3.5 bg-white flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-extrabold uppercase">
                      {u.unitType}
                    </span>
                    <p className="mt-1.5 font-bold text-sm text-ink-900">
                      {u.name} {u.code ? <span className="text-xs font-mono text-ink-400">({u.code})</span> : null}
                    </p>
                    {u.parentName && <p className="text-xs text-ink-500">Parent: {u.parentName}</p>}
                    {u.headName && <p className="text-xs text-ink-600">Head: {u.headName}</p>}
                  </div>
                  <button type="button" onClick={() => handleDeleteOrgUnit(u._id)} className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg cursor-pointer">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* TAB 6: PERFORMANCE, TRAINING & COMPLIANCE */}
      {tab === 'records' && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-ink-100">
            <div>
              <h2 className="text-base font-bold text-ink-900">Performance, Training, Disciplinary &amp; Safety</h2>
              <p className="text-xs text-ink-500">Track appraisals, training certificates, warnings, and workplace safety records</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'performance', label: 'Performance' },
                { id: 'training', label: 'Training' },
                { id: 'disciplinary', label: 'Disciplinary' },
                { id: 'safety', label: 'Health & Safety' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRecordFilter(f.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                    recordFilter === f.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-ink-600 border-ink-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateHRRecord} className="mt-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 bg-ink-50/70 p-3.5 rounded-xl border border-ink-200">
            <select value={recordForm.recordType} onChange={(e) => setRecordForm((f) => ({ ...f, recordType: e.target.value }))} className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs font-bold bg-white">
              <option value="performance">Performance Review</option>
              <option value="training">Training &amp; Certificate</option>
              <option value="disciplinary">Disciplinary / Warning</option>
              <option value="safety">Health &amp; Safety</option>
            </select>
            <select required value={recordForm.employeeId} onChange={(e) => setRecordForm((f) => ({ ...f, employeeId: e.target.value }))} className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs font-semibold bg-white">
              <option value="">Select Employee...</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>{e.firstName} {e.lastName}</option>
              ))}
            </select>
            <input type="text" required value={recordForm.title} onChange={(e) => setRecordForm((f) => ({ ...f, title: e.target.value }))} placeholder="Title / Course / Case" className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs bg-white sm:col-span-2" />
            <input type="date" value={recordForm.effectiveDate} onChange={(e) => setRecordForm((f) => ({ ...f, effectiveDate: e.target.value }))} className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs bg-white" />
            <Button type="submit"><Plus size={14} /> Add Record</Button>
          </form>

          <div className="mt-4 space-y-2.5">
            {hrRecords.length === 0 ? (
              <p className="text-center text-sm text-ink-400 py-8">No HR records found.</p>
            ) : (
              hrRecords.map((r) => (
                <div key={r._id} className="rounded-xl border border-ink-200 p-3.5 bg-white flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-ink-900">{r.employeeName}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {r.recordType}
                      </span>
                      <span className="text-xs text-ink-400">{r.effectiveDate}</span>
                    </div>
                    <p className="text-xs font-semibold text-ink-800 mt-1">{r.title}</p>
                    {r.notes && <p className="text-xs text-ink-500 mt-0.5">{r.notes}</p>}
                  </div>
                  <button type="button" onClick={() => handleDeleteHRRecord(r._id)} className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg cursor-pointer">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            )}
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
            {selectedLeaveBalance && (
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-ink-50 border border-ink-200 p-2.5 text-center text-[11px]">
                <div>
                  <span className="text-ink-400 block">Annual</span>
                  <strong className="text-emerald-700">{selectedLeaveBalance.annual.remaining} / {selectedLeaveBalance.annual.entitled}d</strong>
                </div>
                <div>
                  <span className="text-ink-400 block">Sick</span>
                  <strong className="text-blue-700">{selectedLeaveBalance.sick.remaining} / {selectedLeaveBalance.sick.entitled}d</strong>
                </div>
                <div>
                  <span className="text-ink-400 block">Emergency</span>
                  <strong className="text-amber-700">{selectedLeaveBalance.emergency.remaining} / {selectedLeaveBalance.emergency.entitled}d</strong>
                </div>
              </div>
            )}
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
            <div className="text-xs font-semibold text-ink-600">
              Requested Duration: <strong>{requestedLeaveDays} day{requestedLeaveDays > 1 ? 's' : ''}</strong>
            </div>
            {leaveBalanceExceeded && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
                Cannot submit: Requested {requestedLeaveDays} day(s) exceeds remaining {leaveForm.leaveType} leave balance ({selectedLeaveBalance?.[leaveForm.leaveType]?.remaining ?? 0} day(s)).
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setLeaveModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={leaveBalanceExceeded}>Submit Leave</Button>
            </div>
          </form>
        </div>
      )}

      {/* INTERNATIONAL HR EMPLOYEE REGISTRATION & DOCUMENTS MODAL */}
      {empModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setEmpModalOpen(false)}
        >
          <form
            onSubmit={handleSaveEmployee}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-5 sm:p-6 w-full max-w-2xl max-h-[90dvh] overflow-y-auto space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-ink-100 pb-3">
              <div>
                <h3 className="text-base font-black text-ink-900">
                  {editingEmpId ? 'Edit Employee HR Profile' : 'Register New Employee (International HR Standard)'}
                </h3>
                <p className="text-xs text-ink-500">
                  Personal details, contract &amp; salary, emergency contact, and learning/ID documents
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                className="text-xs font-bold text-ink-400 hover:text-ink-700 px-2 py-1"
              >
                ✕
              </button>
            </div>

            {/* 1. Personal Information & Profile Photo */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-ink-50/70 border border-ink-200 rounded-xl p-3">
                <div className="flex items-center gap-3">
                  {empForm.photoUrl ? (
                    <img src={empForm.photoUrl} alt="Profile" className="h-14 w-14 rounded-full object-cover border-2 border-blue-200" />
                  ) : (
                    <div className="h-14 w-14 rounded-full bg-blue-100 text-blue-700 font-black text-base flex items-center justify-center border border-blue-200">
                      {(empForm.firstName?.[0] || 'E') + (empForm.lastName?.[0] || '')}
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-bold text-ink-900">Employee Profile Photo</p>
                    <p className="text-[11px] text-ink-500">Upload a clear portrait photo</p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 px-3 py-1.5 text-xs font-bold cursor-pointer">
                  <Upload size={13} />
                  <span>{photoUploading ? 'Uploading...' : 'Upload Profile Photo'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleUploadProfilePhoto} disabled={photoUploading} />
                </label>
              </div>
              <p className="text-[11px] font-black uppercase tracking-wider text-blue-700">1. Personal Information</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">First Name *</label>
                  <input type="text" required value={empForm.firstName} onChange={(e) => setEmpForm((f) => ({ ...f, firstName: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Last Name *</label>
                  <input type="text" required value={empForm.lastName} onChange={(e) => setEmpForm((f) => ({ ...f, lastName: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Gender</label>
                  <select value={empForm.gender} onChange={(e) => setEmpForm((f) => ({ ...f, gender: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs">
                    <option value="">Select...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Date of Birth</label>
                  <input type="date" value={empForm.dateOfBirth} onChange={(e) => setEmpForm((f) => ({ ...f, dateOfBirth: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">National ID / Passport *</label>
                  <input type="text" required value={empForm.nationalId} onChange={(e) => setEmpForm((f) => ({ ...f, nationalId: e.target.value }))} placeholder="ID / Passport No." className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Phone *</label>
                  <input type="tel" required value={empForm.phone} onChange={(e) => setEmpForm((f) => ({ ...f, phone: e.target.value }))} placeholder="0911xxxxxx" className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Email</label>
                  <input type="email" value={empForm.email} onChange={(e) => setEmpForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Residential Address</label>
                  <input type="text" value={empForm.address} onChange={(e) => setEmpForm((f) => ({ ...f, address: e.target.value }))} placeholder="Sub-city, Woreda, House No." className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
              </div>
            </div>

            {/* 2. Employment & Compensation */}
            <div className="space-y-2.5 pt-2 border-t border-ink-100">
              <p className="text-[11px] font-black uppercase tracking-wider text-blue-700">2. Employment &amp; Salary</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Employee ID</label>
                  <input type="text" value={empForm.employeeId} onChange={(e) => setEmpForm((f) => ({ ...f, employeeId: e.target.value }))} placeholder="Auto or EMP-001" className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Department</label>
                  <select value={empForm.department} onChange={(e) => setEmpForm((f) => ({ ...f, department: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs">
                    {['Kitchen', 'Bar', 'Main Store', 'Dining & Service', 'Cashier & Billing', 'Finance', 'Human Resources', 'Management', 'Maintenance', 'Security', 'Other'].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Position / Job Title *</label>
                  <input type="text" required value={empForm.position} onChange={(e) => setEmpForm((f) => ({ ...f, position: e.target.value }))} placeholder="e.g. Chef, Waiter" className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Employment Type</label>
                  <select value={empForm.employmentType} onChange={(e) => setEmpForm((f) => ({ ...f, employmentType: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs">
                    <option value="Full-Time">Full-Time</option>
                    <option value="Part-Time">Part-Time</option>
                    <option value="Contract">Contract</option>
                    <option value="Probation">Probation</option>
                    <option value="Intern">Intern</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Hire Date</label>
                  <input type="date" value={empForm.hireDate} onChange={(e) => setEmpForm((f) => ({ ...f, hireDate: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Base Salary (ETB) *</label>
                  <input type="number" min="1" step="0.01" required value={empForm.salary} onChange={(e) => setEmpForm((f) => ({ ...f, salary: e.target.value }))} placeholder="e.g. 8000.00" className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Bank Name</label>
                  <input type="text" value={empForm.bankName} onChange={(e) => setEmpForm((f) => ({ ...f, bankName: e.target.value }))} placeholder="e.g. CBE, Awash" className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Bank Account No.</label>
                  <input type="text" value={empForm.bankAccount} onChange={(e) => setEmpForm((f) => ({ ...f, bankAccount: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-ink-600 mb-1">Status</label>
                  <select value={empForm.status} onChange={(e) => setEmpForm((f) => ({ ...f, status: e.target.value }))} className="w-full rounded-xl border border-ink-200 px-3 py-1.5 text-xs">
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 3. Emergency Contact */}
            <div className="space-y-2.5 pt-2 border-t border-ink-100">
              <p className="text-[11px] font-black uppercase tracking-wider text-blue-700">3. Emergency Contact *</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input type="text" required value={empForm.emergencyContact.name} onChange={(e) => setEmpForm((f) => ({ ...f, emergencyContact: { ...f.emergencyContact, name: e.target.value } }))} placeholder="Contact Name *" className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                <input type="text" required value={empForm.emergencyContact.relationship} onChange={(e) => setEmpForm((f) => ({ ...f, emergencyContact: { ...f.emergencyContact, relationship: e.target.value } }))} placeholder="Relationship * (e.g. Spouse)" className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
                <input type="tel" required value={empForm.emergencyContact.phone} onChange={(e) => setEmpForm((f) => ({ ...f, emergencyContact: { ...f.emergencyContact, phone: e.target.value } }))} placeholder="Emergency Phone *" className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs" />
              </div>
            </div>

            {/* 4. Learning & HR Documents Upload */}
            <div className="space-y-2.5 pt-2 border-t border-ink-100">
              <p className="text-[11px] font-black uppercase tracking-wider text-blue-700">
                4. Learning Certificates &amp; Necessary HR Documents
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={docTypeToUpload}
                  onChange={(e) => setDocTypeToUpload(e.target.value)}
                  className="rounded-xl border border-ink-200 px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="Education / Learning">Education / Learning Certificate</option>
                  <option value="National ID / Passport">National ID / Passport</option>
                  <option value="CV / Resume">CV / Resume</option>
                  <option value="Employment Contract">Employment Contract</option>
                  <option value="Medical Clearance">Medical Clearance</option>
                  <option value="Police Clearance">Police Clearance</option>
                  <option value="Other">Other Document</option>
                </select>
                <label className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 px-3 py-1.5 text-xs font-bold cursor-pointer">
                  <Upload size={13} />
                  <span>{docUploading ? 'Uploading...' : 'Upload File'}</span>
                  <input type="file" className="hidden" onChange={handleUploadHrDoc} disabled={docUploading} />
                </label>
              </div>
              {empForm.documents.length > 0 && (
                <div className="space-y-1.5">
                  {empForm.documents.map((d, idx) => (
                    <div key={idx} className="flex items-center justify-between rounded-lg bg-ink-50 border border-ink-200 px-3 py-1.5 text-xs">
                      <a href={d.url} target="_blank" rel="noreferrer" className="font-semibold text-blue-700 hover:underline flex items-center gap-1.5">
                        <FileText size={13} /> [{d.docType}] {d.title}
                      </a>
                      <button
                        type="button"
                        onClick={() => setEmpForm((f) => ({ ...f, documents: f.documents.filter((_, i) => i !== idx) }))}
                        className="text-red-500 hover:text-red-700 font-bold"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-ink-100">
              <Button type="button" variant="outline" onClick={() => setEmpModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={empSaving}>
                {empSaving ? 'Saving...' : editingEmpId ? 'Save Changes' : 'Register Employee'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
