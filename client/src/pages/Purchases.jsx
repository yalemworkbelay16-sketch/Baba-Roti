import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, ChevronDown, ChevronRight, Eye, X, ShoppingCart, Search, CheckCircle2, Clock, Check, AlertCircle, FileText, Calendar } from 'lucide-react';
import * as XLSX from 'xlsx';
import api from '../api/axios';
import DataTable from '../components/ui/DataTable';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import WorkflowBadge from '../components/ui/WorkflowBadge';
import ApproveModal, { TrailTimeline } from '../components/ui/ApproveModal';
import ExportDropdown from '../components/ui/ExportDropdown';
import SearchableSelect from '../components/ui/SearchableSelect';
import { useAuth } from '../context/AuthContext';
import { getLocalDateKey } from '../utils/dateTime';

const emptyItem = { material: '', quantity: 1, unitCost: 0 };

const toLocalDateKey = getLocalDateKey;

// Which action buttons to show per status
const NEXT_ACTIONS = {
  draft: [{ action: 'check', label: 'Check', cap: 'checkReview' },
  { action: 'cancel', label: 'Cancel', cap: 'voidTransactions', danger: true }],
  checked: [{ action: 'approve', label: 'Approve', cap: 'approveGoods' },
  { action: 'cancel', label: 'Cancel', cap: 'voidTransactions', danger: true }],
  approved: [{ action: 'receive', label: 'Receive', cap: 'recordGoods' },
  { action: 'cancel', label: 'Cancel', cap: 'voidTransactions', danger: true }],
  received: [],
  cancelled: [],
};

const ACTION_COLORS = {
  check: 'bg-blue-600 hover:bg-blue-700',
  approve: 'bg-violet-600 hover:bg-violet-700',
  receive: 'bg-emerald-600 hover:bg-emerald-700',
  cancel: 'bg-red-50 hover:bg-red-100 !text-red-600',
};

export default function Purchases() {
  const navigate = useNavigate();
  const { user, can, canCrud } = useAuth();
  const canEdit = canCrud ? canCrud('purchases', 'edit') : can('recordGoods');
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'draft' | 'checked' | 'approved' | 'received' | 'cancelled'
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [datePreset, setDatePreset] = useState('all'); // 'all' | 'today' | 'week' | 'month' | 'custom'
  const [customDate, setCustomDate] = useState(() => toLocalDateKey(new Date()));
  const [importResult, setImportResult] = useState(null);
  const importRef = useRef();

  // Pre-GRV Purchase Requests state
  const [viewTab, setViewTab] = useState('requests'); // 'requests' | 'grv'
  const [purchaseRequests, setPurchaseRequests] = useState([]);
  const [approvers, setApprovers] = useState([]);
  const [prModalOpen, setPrModalOpen] = useState(false);
  const [prItems, setPrItems] = useState([{ material: '', requestedQty: 1, estimatedUnitCost: 0, note: '' }]);
  const [prApproverId, setPrApproverId] = useState('');
  const [prApprover2Id, setPrApprover2Id] = useState('');
  const [prAuthModal, setPrAuthModal] = useState({ open: false, pr: null, mode: 'approve', password: '', note: '', error: '', loading: false });
  const [prNeededDate, setPrNeededDate] = useState(() => toLocalDateKey(new Date()));
  const [prReason, setPrReason] = useState('');
  const [prSaving, setPrSaving] = useState(false);
  const [prError, setPrError] = useState('');
  const [convertingPrId, setConvertingPrId] = useState(null);
  const [prSearch, setPrSearch] = useState('');
  const [prStatusFilter, setPrStatusFilter] = useState('all');
  const [prStartDate, setPrStartDate] = useState('');
  const [prEndDate, setPrEndDate] = useState('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [supplier, setSupplier] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [fsNumber, setFsNumber] = useState('');
  const [items, setItems] = useState([{ ...emptyItem }]);

  // Detail / trail drawer
  const [detailPurchase, setDetailPurchase] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Approve modal
  const [approveOpen, setApproveOpen] = useState(false);
  const [approveAction, setApproveAction] = useState(null);
  const [approvePurchase, setApprovePurchase] = useState(null);
  const [approveLoading, setApproveLoading] = useState(false);
  const [approveError, setApproveError] = useState(null);

  const loadRequests = () =>
    api.get('/purchase-requests')
      .then(r => setPurchaseRequests(Array.isArray(r.data) ? r.data : []))
      .catch(() => setPurchaseRequests([]));

  const load = () =>
    api.get('/purchases')
      .then(r => setPurchases(Array.isArray(r.data) ? r.data : []))
      .catch(() => setPurchases([]));

  useEffect(() => {
    load();
    loadRequests();
    api.get('/purchase-requests/approvers').then(r => setApprovers(Array.isArray(r.data) ? r.data : [])).catch(() => setApprovers([]));
    api.get('/suppliers').then(r => setSuppliers(Array.isArray(r.data) ? r.data : [])).catch(() => setSuppliers([]));
    api.get('/materials').then(r => setMaterials(Array.isArray(r.data) ? r.data : [])).catch(() => setMaterials([]));
  }, []);

  const dateFilteredPurchases = useMemo(() => {
    if (datePreset === 'all') return purchases;
    const now = new Date();
    const todayKey = toLocalDateKey(now);
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    const weekKey = toLocalDateKey(weekAgo);
    const monthPrefix = todayKey.slice(0, 7);

    return purchases.filter((p) => {
      const k = toLocalDateKey(p.purchaseDate || p.createdAt);
      if (!k) return false;
      if (datePreset === 'today') return k === todayKey;
      if (datePreset === 'week') return k >= weekKey && k <= todayKey;
      if (datePreset === 'month') return k.startsWith(monthPrefix);
      if (datePreset === 'custom') return !customDate || k === customDate;
      return true;
    });
  }, [purchases, datePreset, customDate]);

  // Dynamic counts per status (aligned with active date view)
  const statusCounts = useMemo(() => {
    const counts = { all: dateFilteredPurchases.length, draft: 0, checked: 0, approved: 0, received: 0, cancelled: 0 };
    dateFilteredPurchases.forEach((p) => {
      if (counts[p.status] !== undefined) counts[p.status]++;
    });
    return counts;
  }, [dateFilteredPurchases]);

  // Filtered purchases
  const filteredPurchases = useMemo(() => {
    return dateFilteredPurchases.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (supplierFilter !== 'all') {
        const supId = p.supplier?._id || p.supplier;
        const supName = p.supplier?.name;
        if (supId !== supplierFilter && supName !== supplierFilter) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const inv = (p.invoiceNumber || '').toLowerCase();
        const sup = (p.supplier?.name || '').toLowerCase();
        const itm = p.items?.some(i => (i.material?.name || '').toLowerCase().includes(q));
        if (!inv.includes(q) && !sup.includes(q) && !itm) return false;
      }
      return true;
    });
  }, [dateFilteredPurchases, statusFilter, supplierFilter, search]);

  // ── Export data ──
  const exportData = useMemo(() => {
    return filteredPurchases.map(p => ({
      'Date': new Date(p.purchaseDate).toLocaleDateString(),
      'Invoice No': p.invoiceNumber || '—',
      'FS Number': p.fsNumber || '—',
      'Supplier': p.supplier?.name || '—',
      'Items Count': p.items?.length ?? 0,
      'Items Detail': p.items?.map(i => `${i.material?.name ?? '?'} ×${i.quantity}`).join(', ') || '—',
      'Total (ETB)': Number(p.totalAmount || 0).toFixed(2),
      'Status': p.status,
    }));
  }, [filteredPurchases]);

  const pdfColumns = [
    { header: 'Date', accessor: 'Date' },
    { header: 'Invoice No', accessor: 'Invoice No' },
    { header: 'Supplier', accessor: 'Supplier' },
    { header: 'Items', accessor: 'Items Detail' },
    { header: 'Total (ETB)', accessor: 'Total (ETB)', align: 'right' },
    { header: 'Status', accessor: 'Status', align: 'center' },
  ];

  // ── Import from Excel / CSV ──
  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(ev.target.result, { type: 'binary' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        let created = 0;
        let errors = 0;
        for (const row of rows) {
          try {
            const supplierName = String(row['Supplier'] || row['supplier'] || '').trim();
            const invoice = String(row['Invoice No'] || row['invoiceNumber'] || '').trim();
            const found = suppliers.find(s => s.name.toLowerCase() === supplierName.toLowerCase());
            if (!found) { errors++; continue; }
            await api.post('/purchases', {
              supplier: found._id,
              invoiceNumber: invoice,
              items: [], // imported as empty draft
            });
            created++;
          } catch { errors++; }
        }
        setImportResult({ message: `Import complete — ${created} created, ${errors} skipped.` });
        load();
      } catch (err) {
        setImportResult({ message: 'Import failed: invalid file format.' });
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  // ── Create purchase ──
  const openCreate = () => {
    setConvertingPrId(null);
    setSupplier(''); setInvoiceNumber(''); setFsNumber(''); setItems([{ ...emptyItem }]);
    setCreateOpen(true);
  };

  const openConvertFromPR = (pr) => {
    setConvertingPrId(pr._id);
    setSupplier('');
    setInvoiceNumber(pr.requestNumber ? `GRV-${pr.requestNumber}` : '');
    setFsNumber('');
    setItems(
      (pr.items || []).map(it => ({
        material: it.material?._id || it.material || '',
        quantity: Number(it.requestedQty) || 1,
        unitCost: Number(it.estimatedUnitCost) || 0,
      }))
    );
    setCreateOpen(true);
    setViewTab('grv');
  };

  const openNewPurchaseRequest = () => {
    setPrItems([{ material: '', requestedQty: 1, estimatedUnitCost: 0, note: '' }]);
    setPrApproverId('');
    setPrApprover2Id('');
    setPrNeededDate(toLocalDateKey(new Date()));
    setPrReason('');
    setPrError('');
    setPrModalOpen(true);
  };

  const handleCreatePR = async (e) => {
    e.preventDefault();
    setPrError('');
    const valid = prItems.filter(it => it.material && Number(it.requestedQty) > 0);
    if (valid.length === 0) {
      setPrError('Please select at least one material and quantity.');
      return;
    }
    const assignedApproverIds = [prApproverId, prApprover2Id].filter(Boolean);
    if (assignedApproverIds.length === 0) {
      setPrError('Please assign at least one Approver (Owner / Manager).');
      return;
    }
    setPrSaving(true);
    try {
      await api.post('/purchase-requests', {
        items: valid,
        assignedApproverIds,
        neededDate: prNeededDate,
        reason: prReason,
      });
      setPrModalOpen(false);
      loadRequests();
    } catch (err) {
      setPrError(err.response?.data?.message || 'Failed to submit purchase request');
    } finally {
      setPrSaving(false);
    }
  };

  const openPrAuthModal = (pr, mode) => {
    setPrAuthModal({ open: true, pr, mode, password: '', note: '', error: '', loading: false });
  };

  const handlePrAuthSubmit = async (e) => {
    e.preventDefault();
    const { pr, mode, password, note } = prAuthModal;
    if (!pr || !password) {
      setPrAuthModal((m) => ({ ...m, error: 'Please enter your account password.' }));
      return;
    }
    setPrAuthModal((m) => ({ ...m, error: '', loading: true }));
    try {
      if (mode === 'approve') {
        await api.post(`/purchase-requests/${pr._id}/approve`, { password, approvalNote: note });
      } else {
        await api.post(`/purchase-requests/${pr._id}/reject`, { password, rejectedReason: note || 'Rejected' });
      }
      setPrAuthModal({ open: false, pr: null, mode: 'approve', password: '', note: '', error: '', loading: false });
      loadRequests();
    } catch (err) {
      setPrAuthModal((m) => ({
        ...m,
        loading: false,
        error: err.response?.data?.message || 'Authorization failed.',
      }));
    }
  };

  const handleDeletePR = async (pr) => {
    if (!window.confirm(`Delete purchase request ${pr.requestNumber}?`)) return;
    try {
      await api.delete(`/purchase-requests/${pr._id}`);
      loadRequests();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete');
    }
  };

  const updateItem = (i, patch) =>
    setItems(prev => prev.map((it, idx) => idx === i ? { ...it, ...patch } : it));

  const total = items.reduce((s, it) =>
    s + (Number(it.quantity) || 0) * (Number(it.unitCost) || 0), 0);

  const handleCreate = async (e) => {
    e.preventDefault();
    const res = await api.post('/purchases', {
      supplier, invoiceNumber, fsNumber,
      items: items.filter(it => it.material),
    });
    if (convertingPrId) {
      await api.post(`/purchase-requests/${convertingPrId}/convert`, {
        purchaseId: res.data?._id,
      }).catch(() => { });
      setConvertingPrId(null);
      loadRequests();
    }
    setCreateOpen(false);
    setViewTab('grv');
    load();
  };

  // ── Open approve modal ──
  const openApprove = (purchase, action) => {
    setApprovePurchase(purchase);
    setApproveAction(action);
    setApproveError(null);
    setApproveOpen(true);
  };

  const handleAdvance = async (password, note) => {
    setApproveLoading(true);
    setApproveError(null);
    try {
      await api.post(`/purchases/${approvePurchase._id}/advance`, {
        action: approveAction, password, note,
      });
      setApproveOpen(false);
      load();
    } catch (err) {
      setApproveError(err.response?.data?.message || 'Action failed');
    } finally {
      setApproveLoading(false);
    }
  };

  // ── Detail view ──
  const openDetail = (p) => { setDetailPurchase(p); setDetailOpen(true); };

  // ── Available actions for this user on this purchase ──
  const actionsFor = (purchase) => {
    const possible = NEXT_ACTIONS[purchase.status] ?? [];
    return possible.filter(a => can(a.cap));
  };

  const columns = [
    {
      key: 'purchaseDate', header: 'Date',
      render: r => new Date(r.purchaseDate).toLocaleDateString(),
    },
    { key: 'invoiceNumber', header: 'Invoice', render: r => r.invoiceNumber || '—' },
    { key: 'fsNumber', header: 'FS No', render: r => r.fsNumber || '—' },
    { key: 'supplier', header: 'Supplier', render: r => r.supplier?.name || '—' },
    { key: 'items', header: 'Items', render: r => `${r.items.length} item${r.items.length > 1 ? 's' : ''}` },
    { key: 'totalAmount', header: 'Total', render: r => <span className="tabular font-medium">ETB {r.totalAmount.toFixed(2)}</span> },
    {
      key: 'status', header: 'Status',
      render: r => <WorkflowBadge status={r.status} />,
    },
    {
      key: 'actions', header: '',
      render: r => {
        const acts = actionsFor(r);
        return (
          <div className="flex items-center gap-1.5">
            {/* Detail / trail button */}
            <button
              onClick={() => openDetail(r)}
              className="rounded-md p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
              title="View trail"
            >
              <Eye size={14} />
            </button>
            {acts.map(a => (
              <button
                key={a.action}
                onClick={() => openApprove(r, a.action)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold text-white transition-all ${ACTION_COLORS[a.action]}`}
              >
                {a.label}
              </button>
            ))}
          </div>
        );
      },
    },
  ];

  const filteredRequests = useMemo(() => {
    return purchaseRequests.filter((pr) => {
      if (prStatusFilter !== 'all' && pr.status !== prStatusFilter) return false;
      const dKey = toLocalDateKey(pr.createdAt);
      if (prStartDate && dKey && dKey < prStartDate) return false;
      if (prEndDate && dKey && dKey > prEndDate) return false;
      if (prSearch.trim()) {
        const q = prSearch.trim().toLowerCase();
        const hit =
          (pr.requestNumber || '').toLowerCase().includes(q) ||
          (pr.requestedByName || pr.requestedBy?.name || '').toLowerCase().includes(q) ||
          (pr.approvedByName || pr.assignedApproverName || '').toLowerCase().includes(q) ||
          (pr.reason || '').toLowerCase().includes(q) ||
          (pr.items || []).some((it) => (it.materialName || it.material?.name || '').toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [purchaseRequests, prStatusFilter, prStartDate, prEndDate, prSearch]);

  const prExportData = useMemo(() => {
    const statusLabel = {
      pending: 'Pending Approval',
      approved: 'Approved — Ready to Buy',
      rejected: 'Rejected',
      converted: 'GRV Recorded',
    };
    return filteredRequests.map((pr) => ({
      'PR No': pr.requestNumber,
      'Date': new Date(pr.createdAt).toLocaleDateString(),
      'Needed By': pr.neededDate ? new Date(pr.neededDate).toLocaleDateString() : '—',
      'Requested By': pr.requestedByName || pr.requestedBy?.name || '—',
      'Requested Items': (pr.items || [])
        .map((it) => `${it.materialName || it.material?.name || ''} × ${it.requestedQty} ${it.unit || ''}`.trim())
        .join(', '),
      'Approver': pr.approvedByName || pr.assignedApproverName || 'Owner / Manager',
      'Reason': pr.reason || '—',
      'Status': pr.status === 'converted' && pr.linkedTransactions?.length > 0
        ? `GRV Recorded (${pr.linkedTransactions.length})`
        : (statusLabel[pr.status] || pr.status),
    }));
  }, [filteredRequests]);

  const prPdfColumns = [
    { header: 'PR No', accessor: 'PR No' },
    { header: 'Date', accessor: 'Date' },
    { header: 'Requested By', accessor: 'Requested By' },
    { header: 'Requested Items', accessor: 'Requested Items' },
    { header: 'Approver', accessor: 'Approver' },
    { header: 'Status', accessor: 'Status', align: 'center' },
  ];

  const pendingPrCount = purchaseRequests.filter(r => r.status === 'pending').length;
  const isPrApprover = (pr) => {
    if (!user) return false;
    const assignedIds = [
      ...(Array.isArray(pr.assignedApprovers) ? pr.assignedApprovers.map(a => String(a?._id || a)) : []),
      ...(pr.assignedApprover ? [String(pr.assignedApprover?._id || pr.assignedApprover)] : []),
    ].filter(Boolean);
    if (assignedIds.length > 0) {
      return assignedIds.includes(String(user._id));
    }
    return ['admin', 'manager', 'operation_manager', 'owner', 'dev'].includes(user.role) || Boolean(can('approveGoods'));
  };

  return (
    <div className="space-y-4">
      {/* ── Header: Purchase Approval (Pre-GRV) ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white p-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs">
            <Clock size={14} />
            <span>Purchase Approval (Pre-GRV)</span>
            {pendingPrCount > 0 && (
              <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {pendingPrCount}
              </span>
            )}
          </div>
          <span className="text-xs text-ink-500">
            Approved requests link directly to Cash GRV, Credit GRV, or Fresh Bazaar Receiving.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportDropdown
            data={prExportData}
            fileName={`purchase_approval_report_${prStartDate || 'all'}_to_${prEndDate || 'now'}`}
            sheetName="Purchase Approvals"
            pdfTitle={
              prStartDate || prEndDate
                ? `Purchase Approval Report (${prStartDate || '...'} to ${prEndDate || '...'})`
                : 'Purchase Approval Report'
            }
            pdfColumns={prPdfColumns}
            pdfSummary={[
              { label: 'Total Requests', value: filteredRequests.length },
              { label: 'Pending', value: filteredRequests.filter(r => r.status === 'pending').length },
              { label: 'Approved / GRV Recorded', value: filteredRequests.filter(r => r.status === 'approved' || r.status === 'converted').length },
            ]}
          />
          <button
            type="button"
            onClick={openNewPurchaseRequest}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition"
          >
            <Plus size={14} /> Request Purchase Permission
          </button>
        </div>
      </div>

      {/* ── Filter & Date Range Bar for Purchase Approval Report ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white p-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative w-full sm:w-60">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              type="text"
              value={prSearch}
              onChange={(e) => setPrSearch(e.target.value)}
              placeholder="Search PR No, item, requester, approver..."
              className="w-full rounded-lg border border-ink-200 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-amber-500"
            />
          </div>
          <select
            value={prStatusFilter}
            onChange={(e) => setPrStatusFilter(e.target.value)}
            className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-700"
          >
            <option value="all">All Status ({purchaseRequests.length})</option>
            <option value="pending">Pending ({purchaseRequests.filter(r => r.status === 'pending').length})</option>
            <option value="approved">Approved ({purchaseRequests.filter(r => r.status === 'approved').length})</option>
            <option value="converted">GRV Recorded ({purchaseRequests.filter(r => r.status === 'converted').length})</option>
            <option value="rejected">Rejected ({purchaseRequests.filter(r => r.status === 'rejected').length})</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-ink-500">From:</span>
          <input
            type="date"
            value={prStartDate}
            onChange={(e) => setPrStartDate(e.target.value)}
            className="rounded-lg border border-ink-200 px-2 py-1 text-xs"
          />
          <span className="font-semibold text-ink-500">To:</span>
          <input
            type="date"
            value={prEndDate}
            onChange={(e) => setPrEndDate(e.target.value)}
            className="rounded-lg border border-ink-200 px-2 py-1 text-xs"
          />
          {(prSearch || prStatusFilter !== 'all' || prStartDate || prEndDate) && (
            <button
              type="button"
              onClick={() => { setPrSearch(''); setPrStatusFilter('all'); setPrStartDate(''); setPrEndDate(''); }}
              className="text-xs font-semibold text-red-600 hover:underline px-1.5"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {true && (
        <div className="rounded-xl border border-ink-200 bg-white overflow-hidden shadow-2xs">
          <div className="border-b border-ink-100 bg-amber-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink-900">Purchase Approval Requests (Before GRV)</h2>
              <p className="text-xs text-ink-600">
                1. Storekeeper requests items (e.g. 5 kg Avocado) → 2. Owner/Manager approves → 3. Purchaser buys & clicks <strong>Record GRV</strong>.
              </p>
            </div>
          </div>
          <div className="overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-ink-50 text-[11px] font-semibold uppercase text-ink-600 border-b">
                <tr>
                  <th className="px-3 py-2.5">PR No</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Requested By</th>
                  <th className="px-3 py-2.5">Requested Items</th>
                  <th className="px-3 py-2.5">Approver</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {filteredRequests.map((pr) => (
                  <tr key={pr._id} className="hover:bg-ink-50/40">
                    <td className="px-3 py-2.5 font-mono font-bold text-ink-900">{pr.requestNumber}</td>
                    <td className="px-3 py-2.5">{new Date(pr.createdAt).toLocaleDateString()}</td>
                    <td className="px-3 py-2.5 font-medium">{pr.requestedByName || pr.requestedBy?.name || '—'}</td>
                    <td className="px-3 py-2.5">
                      <div className="space-y-0.5">
                        {(pr.items || []).map((it, idx) => (
                          <div key={idx} className="font-medium text-ink-800">
                            {it.materialName || it.material?.name} — <span className="font-bold text-blue-700">{it.requestedQty} {it.unit}</span>
                          </div>
                        ))}
                        {pr.reason && <div className="text-[11px] text-ink-500 italic">Note: {pr.reason}</div>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-ink-700">{pr.approvedByName || pr.assignedApproverName || 'Owner / Manager'}</td>
                    <td className="px-3 py-2.5">
                      {pr.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          <Clock size={11} /> Pending Approval
                        </span>
                      )}
                      {pr.status === 'approved' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 size={11} /> Approved — Ready to Buy
                        </span>
                      )}
                      {pr.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-800" title={pr.rejectedReason}>
                          <X size={11} /> Rejected
                        </span>
                      )}
                      {pr.status === 'converted' && (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                            <Check size={11} /> GRV Recorded{Array.isArray(pr.linkedTransactions) && pr.linkedTransactions.length > 0 ? ` (${pr.linkedTransactions.length})` : ''}
                          </span>
                          {Array.isArray(pr.linkedTransactions) && pr.linkedTransactions.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {pr.linkedTransactions.map((lt, idx) => (
                                <span
                                  key={lt._id || lt.transaction?._id || idx}
                                  className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700"
                                  title={lt.voucherType ? lt.voucherType.replace(/_/g, ' ').toUpperCase() : 'GRV'}
                                >
                                  {lt.voucherNo || lt.transaction?.voucherNo || lt.voucherType || 'GRV'}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      {pr.status === 'pending' && isPrApprover(pr) && (
                        <>
                          <button
                            type="button"
                            onClick={() => openPrAuthModal(pr, 'approve')}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => openPrAuthModal(pr, 'reject')}
                            className="rounded-lg bg-red-50 hover:bg-red-100 px-2.5 py-1 text-[11px] font-semibold text-red-700"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {pr.status === 'pending' && !isPrApprover(pr) && (
                        <span className="inline-flex items-center rounded-md bg-ink-100 px-2 py-1 text-[10px] font-semibold text-ink-500">
                          Assigned Only
                        </span>
                      )}
                      {(pr.status === 'approved' || pr.status === 'converted') && canEdit && (
                        <div className="inline-flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/transactions/cash-grv?prId=${pr._id}`)}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white"
                            title="Receive via Cash Goods Receiving (Cash GRV)"
                          >
                            Cash GRV
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/transactions/credit-grv?prId=${pr._id}`)}
                            className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2 py-1 text-[11px] font-semibold text-white"
                            title="Receive via Credit Goods Receiving (Credit GRV)"
                          >
                            Credit GRV
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/transactions/fresh-bazaar?prId=${pr._id}`)}
                            className="rounded-lg bg-teal-600 hover:bg-teal-700 px-2 py-1 text-[11px] font-semibold text-white"
                            title="Receive via Fresh Bazaar Receiving"
                          >
                            Fresh Bazaar
                          </button>
                        </div>
                      )}
                      {pr.status !== 'converted' && (
                        <button
                          type="button"
                          onClick={() => handleDeletePR(pr)}
                          className="rounded-md p-1 text-red-500 hover:bg-red-50"
                          title="Delete request"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredRequests.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-ink-400">
                      No purchase approval requests yet. Click <strong>Request Purchase Permission</strong> to create one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {false && (
        <>
          {/* ── Toolbar with Search + Date View ── */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative w-full sm:w-64">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-300" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search invoice, supplier, item…"
                  className="w-full rounded-lg border border-ink-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 shadow-2xs"
                />
              </div>

              {/* Date View Selector */}
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-ink-200 bg-white px-2 py-1 shadow-2xs">
                <Calendar size={13} className="text-blue-600 mr-0.5 shrink-0" />
                {[
                  { id: 'all', label: 'All Dates' },
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: '7 Days' },
                  { id: 'month', label: 'This Month' },
                ].map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDatePreset(d.id)}
                    className={`rounded-lg px-2 py-1 text-xs font-semibold transition cursor-pointer ${datePreset === d.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-ink-600 hover:bg-ink-50'
                      }`}
                  >
                    {d.label}
                  </button>
                ))}
                <input
                  type="date"
                  value={datePreset === 'custom' ? customDate : ''}
                  onChange={(e) => {
                    if (!e.target.value) setDatePreset('all');
                    else { setCustomDate(e.target.value); setDatePreset('custom'); }
                  }}
                  className="rounded-lg border border-ink-200 bg-ink-50/60 px-2 py-1 text-xs font-semibold text-ink-800 outline-none focus:border-blue-500 cursor-pointer"
                  title="Filter purchases by exact date"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ExportDropdown
                data={exportData}
                fileName="purchases_export"
                sheetName="Purchases"
                pdfTitle="Purchase Orders Report"
                pdfColumns={pdfColumns}
                pdfSummary={[
                  { label: 'Total Purchases', value: filteredPurchases.length },
                  { label: 'Total Value (ETB)', value: filteredPurchases.reduce((s, p) => s + (p.totalAmount || 0), 0).toFixed(2) },
                ]}
                showImport={true}
                onImport={() => importRef.current?.click()}
                importLabel="Import Excel"
              />
              <input ref={importRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImport} />
              {canEdit && (
                <Button
                  style={{ background: 'linear-gradient(135deg,#1a56db,#0d2d80)', color: 'white' }}
                  onClick={openCreate}
                >
                  <Plus size={16} /> Record purchase
                </Button>
              )}
            </div>
          </div>
          {importResult && (
            <div className="flex items-start justify-between rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              <p className="font-medium">{importResult.message}</p>
              <button onClick={() => setImportResult(null)} className="ml-4 text-blue-500 hover:text-blue-700">
                <X size={16} />
              </button>
            </div>
          )}

          {/* ── Quick Purchase Status & Supplier Filter Badges ── */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-blue-200/80 bg-white p-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {/* All */}
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === 'all'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
              >
                <span>All</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${statusFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}>
                  {statusCounts.all}
                </span>
              </button>

              {/* Draft */}
              <button
                type="button"
                onClick={() => setStatusFilter('draft')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === 'draft'
                  ? 'bg-amber-500 text-white shadow-xs ring-2 ring-amber-400/40'
                  : 'bg-amber-50 text-amber-800 border border-amber-200/80 hover:bg-amber-100'
                  }`}
              >
                <Clock size={12} className={statusFilter === 'draft' ? 'text-white' : 'text-amber-600'} />
                <span>Draft</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${statusFilter === 'draft' ? 'bg-white/25 text-white' : 'bg-amber-200 text-amber-900'
                  }`}>
                  {statusCounts.draft}
                </span>
              </button>

              {/* Checked */}
              <button
                type="button"
                onClick={() => setStatusFilter('checked')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === 'checked'
                  ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-400/40'
                  : 'bg-blue-50 text-blue-800 border border-blue-200/80 hover:bg-blue-100'
                  }`}
              >
                <Check size={12} className={statusFilter === 'checked' ? 'text-white' : 'text-blue-600'} />
                <span>Checked</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${statusFilter === 'checked' ? 'bg-white/25 text-white' : 'bg-blue-200 text-blue-900'
                  }`}>
                  {statusCounts.checked}
                </span>
              </button>

              {/* Approved */}
              <button
                type="button"
                onClick={() => setStatusFilter('approved')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === 'approved'
                  ? 'bg-violet-600 text-white shadow-xs ring-2 ring-violet-400/40'
                  : 'bg-violet-50 text-violet-800 border border-violet-200/80 hover:bg-violet-100'
                  }`}
              >
                <CheckCircle2 size={12} className={statusFilter === 'approved' ? 'text-white' : 'text-violet-600'} />
                <span>Approved</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${statusFilter === 'approved' ? 'bg-white/25 text-white' : 'bg-violet-200 text-violet-900'
                  }`}>
                  {statusCounts.approved}
                </span>
              </button>

              {/* Received */}
              <button
                type="button"
                onClick={() => setStatusFilter('received')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === 'received'
                  ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-400/40'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200/80 hover:bg-emerald-100'
                  }`}
              >
                <CheckCircle2 size={12} className={statusFilter === 'received' ? 'text-white' : 'text-emerald-600'} />
                <span>Received</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${statusFilter === 'received' ? 'bg-white/25 text-white' : 'bg-emerald-200 text-emerald-900'
                  }`}>
                  {statusCounts.received}
                </span>
              </button>

              {/* Cancelled */}
              <button
                type="button"
                onClick={() => setStatusFilter('cancelled')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === 'cancelled'
                  ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-400/40'
                  : 'bg-rose-50 text-rose-800 border border-rose-200/80 hover:bg-rose-100'
                  }`}
              >
                <AlertCircle size={12} className={statusFilter === 'cancelled' ? 'text-white' : 'text-rose-600'} />
                <span>Cancelled</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${statusFilter === 'cancelled' ? 'bg-white/25 text-white' : 'bg-rose-200 text-rose-900'
                  }`}>
                  {statusCounts.cancelled}
                </span>
              </button>
            </div>

            {/* Supplier Quick Filter Dropdown */}
            {suppliers.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-ink-600 self-end sm:self-auto">
                <span className="font-medium text-ink-400">Supplier:</span>
                <select
                  value={supplierFilter}
                  onChange={(e) => setSupplierFilter(e.target.value)}
                  className="rounded-lg border border-ink-200 bg-white px-2.5 py-1 text-xs font-medium text-ink-700 outline-none focus:border-blue-500 shadow-2xs"
                >
                  <option value="all">All Suppliers ({suppliers.length})</option>
                  {suppliers.map((s) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
                </select>
                {(statusFilter !== 'all' || supplierFilter !== 'all' || datePreset !== 'all' || search) && (
                  <button
                    type="button"
                    onClick={() => { setStatusFilter('all'); setSupplierFilter('all'); setDatePreset('all'); setSearch(''); }}
                    className="text-xs text-ink-400 hover:text-ink-700 underline pl-1"
                    title="Reset filters"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>

          <DataTable
            columns={columns}
            data={filteredPurchases}
            emptyMessage={
              statusFilter !== 'all'
                ? `No ${statusFilter} purchases found.`
                : supplierFilter !== 'all'
                  ? 'No purchases found for selected supplier.'
                  : search
                    ? `No purchases matching "${search}".`
                    : 'No purchases recorded yet.'
            }
            title="Purchase Orders"
            icon={<ShoppingCart size={15} />}
          />

          {/* ── Create Modal ── */}
          <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Record a purchase" width="max-w-2xl">
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink-600">Supplier *</label>
                  <SearchableSelect
                    required
                    options={suppliers}
                    value={supplier}
                    onChange={val => setSupplier(val)}
                    placeholder="Search supplier..."
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink-600">Invoice number</label>
                  <input value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)}
                    className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink-600">FS Number</label>
                  <input value={fsNumber} onChange={e => setFsNumber(e.target.value)} placeholder="e.g. FS-000123"
                    className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-blue-500" />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-semibold text-ink-700">Items purchased</label>
                  <button type="button" onClick={() => setItems([...items, { ...emptyItem }])}
                    className="text-xs font-semibold text-blue-600 hover:underline">+ Add line</button>
                </div>
                <div className="space-y-2">
                  {items.map((it, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2">
                      <SearchableSelect
                        required
                        options={materials}
                        value={it.material}
                        onChange={val => updateItem(i, { material: val })}
                        placeholder="Search material…"
                        className="col-span-5"
                      />
                      <input type="number" step="any" min="0" placeholder="Qty" value={it.quantity}
                        onChange={e => updateItem(i, { quantity: e.target.value })}
                        className="col-span-3 rounded-lg border border-ink-200 px-2 py-2 text-sm outline-none focus:border-blue-500" />
                      <input type="number" step="any" min="0" placeholder="Unit cost" value={it.unitCost}
                        onChange={e => updateItem(i, { unitCost: e.target.value })}
                        className="col-span-3 rounded-lg border border-ink-200 px-2 py-2 text-sm outline-none focus:border-blue-500" />
                      <button type="button" onClick={() => setItems(items.filter((_, idx) => idx !== i))}
                        className="col-span-1 flex items-center justify-center text-ink-300 hover:text-red-500">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-ink-50 px-4 py-3">
                <span className="text-sm font-medium text-ink-600">Total amount</span>
                <span className="tabular text-lg font-bold text-ink-900">ETB {total.toFixed(2)}</span>
              </div>

              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
                Purchase will be saved as <strong>Draft</strong>. A checker must verify before stock is affected.
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
                <Button type="submit" style={{ background: 'linear-gradient(135deg,#1a56db,#0d2d80)', color: 'white' }}>
                  Save as Draft
                </Button>
              </div>
            </form>
          </Modal>

          {/* ── Detail / Trail Modal ── */}
          <Modal
            open={detailOpen}
            onClose={() => setDetailOpen(false)}
            title={`Purchase — ${detailPurchase?.invoiceNumber || detailPurchase?._id?.slice(-6)}`}
            width="max-w-lg"
          >
            {detailPurchase && (
              <div className="space-y-4">
                {/* Summary */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs text-ink-400">Supplier</p><p className="font-medium">{detailPurchase.supplier?.name}</p></div>
                  <div><p className="text-xs text-ink-400">Status</p><WorkflowBadge status={detailPurchase.status} /></div>
                  <div><p className="text-xs text-ink-400">Date</p><p className="font-medium">{new Date(detailPurchase.purchaseDate).toLocaleDateString()}</p></div>
                  <div><p className="text-xs text-ink-400">Total</p><p className="font-semibold">ETB {detailPurchase.totalAmount?.toFixed(2)}</p></div>
                </div>

                {/* Sign-offs */}
                <div className="rounded-lg bg-ink-50 p-3 text-xs space-y-1">
                  {[
                    { label: 'Recorded by', who: detailPurchase.recordedBy, at: detailPurchase.createdAt },
                    { label: 'Checked by', who: detailPurchase.checkedBy, at: detailPurchase.checkedAt },
                    { label: 'Approved by', who: detailPurchase.approvedBy, at: detailPurchase.approvedAt },
                    { label: 'Received by', who: detailPurchase.receivedBy, at: detailPurchase.receivedAt },
                  ].filter(e => e.who).map((e, i) => (
                    <div key={i} className="flex justify-between">
                      <span className="text-ink-500">{e.label}</span>
                      <span className="font-medium text-ink-700">
                        {e.who?.name ?? '—'} {e.at ? `· ${new Date(e.at).toLocaleDateString()}` : ''}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Audit trail */}
                <TrailTimeline trail={detailPurchase.trail ?? []} />

                {/* Next actions from detail view too */}
                {actionsFor(detailPurchase).length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1 border-t border-ink-100">
                    {actionsFor(detailPurchase).map(a => (
                      <button key={a.action}
                        onClick={() => { setDetailOpen(false); openApprove(detailPurchase, a.action); }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${ACTION_COLORS[a.action]}`}>
                        {a.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Modal>

          {/* ── Approve Modal ── */}
          <ApproveModal
            open={approveOpen}
            onClose={() => setApproveOpen(false)}
            onConfirm={handleAdvance}
            action={approveAction}
            entityLabel={approvePurchase?.invoiceNumber || `Purchase #${approvePurchase?._id?.slice(-6)}`}
            loading={approveLoading}
            error={approveError}
            currentStatus={approvePurchase?.status}
            mode="purchase"
            trail={approvePurchase?.trail ?? []}
          />
        </>
      )}

      {/* ── New Purchase Request Modal ── */}
      <Modal open={prModalOpen} onClose={() => setPrModalOpen(false)} title="Request Purchase Permission (Pre-GRV)">
        <form onSubmit={handleCreatePR} className="space-y-4 text-xs">
          {prError && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-700 font-semibold">
              {prError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-ink-700 mb-1">Assigned Approver 1 *</label>
              <select
                required
                value={prApproverId}
                onChange={(e) => setPrApproverId(e.target.value)}
                className="w-full rounded-lg border border-ink-200 px-2.5 py-2 text-xs bg-white text-slate-900"
              >
                <option value="">Select Approver 1 *</option>
                {approvers.map((a) => (
                  <option key={a._id} value={a._id}>{a.name} ({a.role})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-ink-700 mb-1">Assigned Approver 2 (Optional)</label>
              <select
                value={prApprover2Id}
                onChange={(e) => setPrApprover2Id(e.target.value)}
                className="w-full rounded-lg border border-ink-200 px-2.5 py-2 text-xs bg-white text-slate-900"
              >
                <option value="">None (Optional 2nd Person)</option>
                {approvers.filter(a => a._id !== prApproverId).map((a) => (
                  <option key={a._id} value={a._id}>{a.name} ({a.role})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-ink-700 mb-1">Needed By Date</label>
              <input
                type="date"
                value={prNeededDate}
                onChange={(e) => setPrNeededDate(e.target.value)}
                className="w-full rounded-lg border border-ink-200 px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-ink-700">Items Needed to Purchase *</label>
              <button
                type="button"
                onClick={() => setPrItems((prev) => [...prev, { material: '', requestedQty: 1, estimatedUnitCost: 0, note: '' }])}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                + Add Item
              </button>
            </div>
            {prItems.map((it, idx) => {
              const mat = materials.find((m) => m._id === it.material);
              return (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center rounded-lg border border-ink-200 p-2">
                  <div className="col-span-6">
                    <SearchableSelect
                      options={materials.map((m) => ({ value: m._id, label: `${m.name} (${m.unit})` }))}
                      value={it.material}
                      onChange={(val) => {
                        const found = materials.find((m) => m._id === val);
                        setPrItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, material: val, estimatedUnitCost: found?.unitCost || 0 } : row
                          )
                        );
                      }}
                      placeholder="Select item (e.g. Avocado)..."
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={it.requestedQty}
                      onChange={(e) =>
                        setPrItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, requestedQty: e.target.value } : row))
                        )
                      }
                      placeholder="Qty"
                      className="w-full rounded border border-ink-200 px-2 py-1.5 text-xs"
                      required
                    />
                  </div>
                  <div className="col-span-2 text-[11px] font-semibold text-ink-500">
                    {mat?.unit || 'unit'}
                  </div>
                  <div className="col-span-1 text-right">
                    {prItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPrItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-red-500 hover:text-red-700"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <label className="block font-semibold text-ink-700 mb-1">Reason / Notes</label>
            <input
              type="text"
              value={prReason}
              onChange={(e) => setPrReason(e.target.value)}
              placeholder="e.g. Low kitchen stock for weekend service"
              className="w-full rounded-lg border border-ink-200 px-2.5 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setPrModalOpen(false)}>Cancel</Button>
            <Button variant="brass" type="submit" disabled={prSaving}>
              {prSaving ? 'Sending...' : 'Send for Approval'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Password Verification Modal for Assigned Approver ── */}
      <Modal
        open={prAuthModal.open}
        onClose={() => !prAuthModal.loading && setPrAuthModal((m) => ({ ...m, open: false }))}
        title={prAuthModal.mode === 'approve'
          ? `Approve Purchase Request (${prAuthModal.pr?.requestNumber || ''})`
          : `Reject Purchase Request (${prAuthModal.pr?.requestNumber || ''})`}
      >
        <form onSubmit={handlePrAuthSubmit} className="space-y-3 text-xs">
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-amber-900">
            Assigned Approver(s): <strong>{prAuthModal.pr?.assignedApproverName || 'Owner / Manager'}</strong>.
            Enter your personal account password to confirm.
          </div>

          {prAuthModal.error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-700 font-semibold">
              {prAuthModal.error}
            </div>
          )}

          <div>
            <label className="block font-semibold text-ink-700 mb-1">Your Password *</label>
            <input
              type="password"
              required
              autoFocus
              value={prAuthModal.password}
              onChange={(e) => setPrAuthModal((m) => ({ ...m, password: e.target.value }))}
              placeholder="Enter your account password..."
              className="w-full rounded-lg border border-ink-200 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-ink-700 mb-1">
              {prAuthModal.mode === 'approve' ? 'Approval Note (Optional)' : 'Rejection Reason *'}
            </label>
            <input
              type="text"
              required={prAuthModal.mode === 'reject'}
              value={prAuthModal.note}
              onChange={(e) => setPrAuthModal((m) => ({ ...m, note: e.target.value }))}
              placeholder={prAuthModal.mode === 'approve' ? 'Optional note...' : 'Reason for rejection...'}
              className="w-full rounded-lg border border-ink-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              type="button"
              disabled={prAuthModal.loading}
              onClick={() => setPrAuthModal((m) => ({ ...m, open: false }))}
            >
              Cancel
            </Button>
            <Button
              variant="brass"
              type="submit"
              disabled={prAuthModal.loading}
              className={prAuthModal.mode === 'reject' ? '!bg-red-600 hover:!bg-red-700' : '!bg-emerald-600 hover:!bg-emerald-700'}
            >
              {prAuthModal.loading
                ? 'Verifying...'
                : prAuthModal.mode === 'approve'
                  ? 'Confirm & Approve'
                  : 'Confirm & Reject'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
