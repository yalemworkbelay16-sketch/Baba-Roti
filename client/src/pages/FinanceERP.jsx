import React, { useEffect, useState, useCallback } from 'react';
import {
  Landmark, TrendingUp, Wallet, FileSpreadsheet, Receipt, Percent, Target,
  Plus, RefreshCw, Trash2, Building2, ArrowDownCircle, ArrowUpCircle, Sparkles
} from 'lucide-react';
import api from '../api/axios';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ExportDropdown from '../components/ui/ExportDropdown';

const fmt = (n) => `ETB ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const TABS = [
  { id: 'overview', label: 'Overview & Statements', icon: TrendingUp },
  { id: 'transactions', label: 'Income & Expenses', icon: ArrowUpCircle },
  { id: 'cash', label: 'Cash & Bank', icon: Wallet },
  { id: 'payables', label: 'Accounts Payable (AP)', icon: Receipt },
  { id: 'receivables', label: 'Accounts Receivable (AR)', icon: FileSpreadsheet },
  { id: 'ledger', label: 'Chart of Accounts & Journal', icon: Landmark },
  { id: 'vat', label: 'VAT & Tax', icon: Percent },
  { id: 'budgets', label: 'Budgets', icon: Target },
];

export default function FinanceERP() {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState({
    summary: {},
    accounts: [],
    entries: [],
    budgetComparison: [],
  });

  // Modals
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryForm, setEntryForm] = useState({
    entryType: 'revenue',
    reference: '',
    date: new Date().toISOString().slice(0, 10),
    dueDate: '',
    partyName: '',
    category: 'General',
    description: '',
    amount: '',
    vatAmount: '',
    paymentMethod: 'Cash',
    debitAccount: '',
    creditAccount: '',
  });

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountForm, setAccountForm] = useState({
    code: '',
    name: '',
    type: 'Asset',
    subType: 'Bank',
    balance: '',
    bankName: '',
    accountNumber: '',
  });

  const [payModalEntry, setPayModalEntry] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payAccountId, setPayAccountId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const res = await api.get('/finance/dashboard', { params });
      setData(res.data || { summary: {}, accounts: [], entries: [], budgetComparison: [] });
    } catch (err) {
      console.error('Finance load error:', err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { summary = {}, accounts = [], entries = [], budgetComparison = [] } = data;
  const cashAccounts = accounts.filter((a) => ['Cash', 'Bank', 'Petty Cash'].includes(a.subType));
  const revenues = entries.filter((e) => e.entryType === 'revenue');
  const expenses = entries.filter((e) => e.entryType === 'expense');
  const incomeAndExpenses = entries.filter((e) => e.entryType === 'revenue' || e.entryType === 'expense');
  const payables = entries.filter((e) => e.entryType === 'payable');
  const receivables = entries.filter((e) => e.entryType === 'receivable');
  const journals = entries.filter((e) => e.entryType === 'journal');

  const openNewEntry = (type) => {
    const defaultCashId = cashAccounts[0]?._id || '';
    setEntryForm({
      entryType: type,
      reference: '',
      date: new Date().toISOString().slice(0, 10),
      dueDate: '',
      partyName: '',
      category: 'General',
      description: '',
      amount: '',
      vatAmount: '',
      paymentMethod: 'Cash',
      debitAccount: type === 'revenue' ? defaultCashId : '',
      creditAccount: type === 'expense' ? defaultCashId : '',
    });
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    try {
      await api.post('/finance/entries', entryForm);
      setEntryModalOpen(false);
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save entry');
    }
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    try {
      await api.post('/finance/accounts', accountForm);
      setAccountModalOpen(false);
      setAccountForm({ code: '', name: '', type: 'Asset', subType: 'Bank', balance: '', bankName: '', accountNumber: '' });
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save account');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payModalEntry) return;
    try {
      await api.post(`/finance/entries/${payModalEntry._id}/pay`, {
        paymentAmount: Number(payAmount) || 0,
        paymentMethod: payMethod,
        accountId: payAccountId || cashAccounts[0]?._id || '',
      });
      setPayModalEntry(null);
      setPayAmount('');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record payment');
    }
  };

  const handleDeleteEntry = async (id) => {
    if (!window.confirm('Delete this finance entry?')) return;
    try {
      await api.delete(`/finance/entries/${id}`);
      loadData();
    } catch (err) {
      alert('Failed to delete entry');
    }
  };

  const statementExportData = [
    { Line: 'Total Revenue', Amount: Number(summary.totalRevenue || 0).toFixed(2) },
    { Line: 'Total Expenses', Amount: Number(summary.totalExpenses || 0).toFixed(2) },
    { Line: 'Net Profit / (Loss)', Amount: Number(summary.netProfit || 0).toFixed(2) },
    { Line: 'Cash & Bank Balances', Amount: Number(summary.totalCashAndBank || 0).toFixed(2) },
    { Line: 'Accounts Receivable (AR)', Amount: Number(summary.totalReceivablesPending || 0).toFixed(2) },
    { Line: 'Accounts Payable (AP)', Amount: Number(summary.totalPayablesPending || 0).toFixed(2) },
    { Line: 'Output VAT', Amount: Number(summary.outputVat || 0).toFixed(2) },
    { Line: 'Input VAT', Amount: Number(summary.inputVat || 0).toFixed(2) },
    { Line: 'Net VAT Payable', Amount: Number(summary.netVatPayable || 0).toFixed(2) },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#0d2d80] to-[#1a56db] p-5 text-white shadow-md">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Landmark size={22} /> Finance Management ERP
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
              <Sparkles size={11} /> Standalone Mode • Auto-Sync with POS, Purchases & HR: Coming Soon
            </span>
          </div>
          <p className="text-xs text-blue-100 mt-1">
            Independent Finance System: Income, Expenses, Cash & Bank, Payables (AP), Receivables (AR), Ledger, VAT & Budgets
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg bg-white/15 border border-white/25 px-2.5 py-1.5 text-xs text-white"
            title="Start Date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg bg-white/15 border border-white/25 px-2.5 py-1.5 text-xs text-white"
            title="End Date"
          />
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1 rounded-lg bg-white/20 hover:bg-white/30 px-3 py-1.5 text-xs font-semibold transition"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-xl border border-ink-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-ink-400">Total Revenue</p>
          <p className="text-base font-bold text-emerald-700 mt-1">{fmt(summary.totalRevenue)}</p>
        </div>
        <div className="rounded-xl border border-ink-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-ink-400">Total Expenses</p>
          <p className="text-base font-bold text-red-600 mt-1">{fmt(summary.totalExpenses)}</p>
        </div>
        <div className="rounded-xl border border-ink-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-ink-400">Net Profit</p>
          <p className={`text-base font-bold mt-1 ${(summary.netProfit || 0) >= 0 ? 'text-blue-700' : 'text-red-600'}`}>
            {fmt(summary.netProfit)}
          </p>
        </div>
        <div className="rounded-xl border border-ink-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-ink-400">Cash & Bank</p>
          <p className="text-base font-bold text-ink-900 mt-1">{fmt(summary.totalCashAndBank)}</p>
        </div>
        <div className="rounded-xl border border-ink-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-ink-400">Payables (AP)</p>
          <p className="text-base font-bold text-amber-700 mt-1">{fmt(summary.totalPayablesPending)}</p>
        </div>
        <div className="rounded-xl border border-ink-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase text-ink-400">Receivables (AR)</p>
          <p className="text-base font-bold text-indigo-700 mt-1">{fmt(summary.totalReceivablesPending)}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-ink-200 pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                active ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-ink-600 border border-ink-200 hover:bg-ink-50'
              }`}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & STATEMENTS */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink-900">Income Statement (P&L) & Financial Summary</h2>
            <div className="flex items-center gap-2">
              <Button variant="brass" onClick={() => openNewEntry('revenue')}>
                <Plus size={14} /> Record Income
              </Button>
              <Button variant="ghost" onClick={() => openNewEntry('expense')}>
                <Plus size={14} /> Record Expense
              </Button>
              <ExportDropdown
                data={statementExportData}
                fileName="baba_roti_financial_statement"
                pdfTitle="Baba Roti - Financial Statement (P&L)"
                pdfColumns={[
                  { header: 'Statement Line', accessor: 'Line' },
                  { header: 'Amount (ETB)', accessor: 'Amount', align: 'right' },
                ]}
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-ink-200 bg-white p-4 shadow-2xs space-y-2.5">
              <h3 className="text-xs font-bold uppercase text-ink-500 border-b pb-2">Income Statement (P&L)</h3>
              <div className="flex justify-between text-xs"><span>Total Revenue ({revenues.length} entries)</span><span className="font-semibold text-emerald-700">{fmt(summary.totalRevenue)}</span></div>
              <div className="flex justify-between text-xs"><span>Less: Total Expenses ({expenses.length} entries)</span><span className="font-semibold text-red-600">({fmt(summary.totalExpenses)})</span></div>
              <div className="flex justify-between text-sm font-bold border-t pt-2">
                <span>Net Profit / (Loss)</span>
                <span className={(summary.netProfit || 0) >= 0 ? 'text-emerald-700' : 'text-red-600'}>{fmt(summary.netProfit)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-ink-200 bg-white p-4 shadow-2xs space-y-2.5">
              <h3 className="text-xs font-bold uppercase text-ink-500 border-b pb-2">Balance Sheet Snapshot</h3>
              <div className="flex justify-between text-xs"><span>Cash & Bank Balances</span><span className="font-semibold">{fmt(summary.totalCashAndBank)}</span></div>
              <div className="flex justify-between text-xs"><span>Accounts Receivable (AR)</span><span className="font-semibold">{fmt(summary.totalReceivablesPending)}</span></div>
              <div className="flex justify-between text-xs"><span>Accounts Payable (AP)</span><span className="font-semibold text-amber-700">{fmt(summary.totalPayablesPending)}</span></div>
              <div className="flex justify-between text-xs"><span>Net VAT Payable</span><span className="font-semibold text-purple-700">{fmt(summary.netVatPayable)}</span></div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INCOME & EXPENSES (STANDALONE) */}
      {activeTab === 'transactions' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink-900">Standalone Income & Expense Entries</h2>
            <div className="flex items-center gap-2">
              <Button variant="brass" onClick={() => openNewEntry('revenue')}><Plus size={14} /> Add Income</Button>
              <Button variant="ghost" onClick={() => openNewEntry('expense')}><Plus size={14} /> Add Expense</Button>
            </div>
          </div>
          <div className="overflow-auto rounded-xl border border-ink-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-ink-50 text-[11px] font-semibold uppercase text-ink-600 border-b">
                <tr>
                  <th className="px-3 py-2.5">Ref</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Description</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">VAT</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {incomeAndExpenses.map((e) => (
                  <tr key={e._id} className="hover:bg-ink-50/40">
                    <td className="px-3 py-2 font-mono">{e.reference}</td>
                    <td className="px-3 py-2">{e.date ? new Date(e.date).toLocaleDateString() : '—'}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        e.entryType === 'revenue' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {e.entryType === 'revenue' ? <ArrowDownCircle size={10} /> : <ArrowUpCircle size={10} />}
                        {e.entryType === 'revenue' ? 'Income' : 'Expense'}
                      </span>
                    </td>
                    <td className="px-3 py-2">{e.category}</td>
                    <td className="px-3 py-2 text-ink-600">{e.description || e.partyName || '—'}</td>
                    <td className={`px-3 py-2 text-right font-bold ${e.entryType === 'revenue' ? 'text-emerald-700' : 'text-red-600'}`}>
                      {fmt(e.amount)}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-500">{fmt(e.vatAmount)}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" onClick={() => handleDeleteEntry(e._id)} className="text-red-500 hover:text-red-700 p-1">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
                {incomeAndExpenses.length === 0 && (
                  <tr><td colSpan={8} className="px-3 py-6 text-center text-ink-400">No income or expense entries recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CASH & BANK */}
      {activeTab === 'cash' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink-900">Cash Drawer, Bank Accounts & Petty Cash</h2>
            <Button variant="brass" onClick={() => setAccountModalOpen(true)}>
              <Plus size={14} /> Add Bank / Cash Account
            </Button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {cashAccounts.map((acc) => (
              <div key={acc._id} className="rounded-xl border border-ink-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-ink-400">{acc.code}</span>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">{acc.subType}</span>
                </div>
                <h3 className="text-sm font-bold text-ink-900 mt-1">{acc.name}</h3>
                {acc.bankName && <p className="text-xs text-ink-500 flex items-center gap-1 mt-0.5"><Building2 size={12} /> {acc.bankName} {acc.accountNumber ? `(${acc.accountNumber})` : ''}</p>}
                <p className="text-lg font-bold text-emerald-700 mt-3">{fmt(acc.balance)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4 & 5: PAYABLES & RECEIVABLES */}
      {(activeTab === 'payables' || activeTab === 'receivables') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink-900">
              {activeTab === 'payables' ? 'Accounts Payable (Supplier Bills)' : 'Accounts Receivable (Customer / Catering Invoices)'}
            </h2>
            <Button variant="brass" onClick={() => openNewEntry(activeTab === 'payables' ? 'payable' : 'receivable')}>
              <Plus size={14} /> {activeTab === 'payables' ? 'Add Supplier Bill' : 'Add Customer Invoice'}
            </Button>
          </div>
          <div className="overflow-auto rounded-xl border border-ink-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-ink-50 text-[11px] font-semibold uppercase text-ink-600 border-b">
                <tr>
                  <th className="px-3 py-2.5">Ref</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">{activeTab === 'payables' ? 'Supplier' : 'Customer'}</th>
                  <th className="px-3 py-2.5">Description</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">Paid</th>
                  <th className="px-3 py-2.5 text-right">Balance</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {(activeTab === 'payables' ? payables : receivables).map((e) => {
                  const bal = Math.max(0, (e.amount || 0) - (e.paidAmount || 0));
                  return (
                    <tr key={e._id} className="hover:bg-ink-50/40">
                      <td className="px-3 py-2 font-mono">{e.reference}</td>
                      <td className="px-3 py-2">{e.date ? new Date(e.date).toLocaleDateString() : '—'}</td>
                      <td className="px-3 py-2 font-semibold">{e.partyName || '—'}</td>
                      <td className="px-3 py-2 text-ink-600">{e.description || '—'}</td>
                      <td className="px-3 py-2 text-right font-medium">{fmt(e.amount)}</td>
                      <td className="px-3 py-2 text-right text-emerald-700">{fmt(e.paidAmount)}</td>
                      <td className="px-3 py-2 text-right font-bold text-amber-700">{fmt(bal)}</td>
                      <td className="px-3 py-2 text-center">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          e.status === 'Paid' ? 'bg-emerald-100 text-emerald-800' : e.status === 'Partial' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                        }`}>{e.status}</span>
                      </td>
                      <td className="px-3 py-2 text-right space-x-1">
                        {bal > 0 && (
                          <button
                            type="button"
                            onClick={() => { setPayModalEntry(e); setPayAmount(String(bal)); setPayAccountId(cashAccounts[0]?._id || ''); }}
                            className="rounded bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                          >
                            Pay
                          </button>
                        )}
                        <button type="button" onClick={() => handleDeleteEntry(e._id)} className="text-red-500 hover:text-red-700 p-1">
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {(activeTab === 'payables' ? payables : receivables).length === 0 && (
                  <tr><td colSpan={9} className="px-3 py-6 text-center text-ink-400">No records found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: CHART OF ACCOUNTS & JOURNAL */}
      {activeTab === 'ledger' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-ink-200 bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-ink-900">Chart of Accounts</h3>
              <Button variant="ghost" onClick={() => setAccountModalOpen(true)}><Plus size={13} /> Account</Button>
            </div>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-ink-50 text-[11px] uppercase text-ink-500">
                  <tr><th className="px-2 py-2">Code</th><th className="px-2 py-2">Account Name</th><th className="px-2 py-2">Type</th><th className="px-2 py-2 text-right">Balance</th></tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {accounts.map((a) => (
                    <tr key={a._id}>
                      <td className="px-2 py-1.5 font-mono">{a.code}</td>
                      <td className="px-2 py-1.5 font-medium">{a.name}</td>
                      <td className="px-2 py-1.5">{a.type}</td>
                      <td className="px-2 py-1.5 text-right font-semibold">{fmt(a.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-ink-200 bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-ink-900">Journal Entries</h3>
              <Button variant="brass" onClick={() => openNewEntry('journal')}><Plus size={13} /> New Journal</Button>
            </div>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-ink-50 text-[11px] uppercase text-ink-500">
                  <tr><th className="px-2 py-2">Date</th><th className="px-2 py-2">Description</th><th className="px-2 py-2 text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {journals.map((j) => (
                    <tr key={j._id}>
                      <td className="px-2 py-1.5">{new Date(j.date).toLocaleDateString()}</td>
                      <td className="px-2 py-1.5">{j.description || j.reference}</td>
                      <td className="px-2 py-1.5 text-right font-semibold">{fmt(j.amount)}</td>
                    </tr>
                  ))}
                  {journals.length === 0 && <tr><td colSpan={3} className="px-2 py-4 text-center text-ink-400">No journal entries yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: VAT & TAX */}
      {activeTab === 'vat' && (
        <div className="rounded-xl border border-ink-200 bg-white p-5 max-w-xl space-y-3">
          <h2 className="text-sm font-bold text-ink-900">VAT & Tax Summary (Standalone)</h2>
          <div className="flex justify-between text-xs border-b pb-2"><span>Output VAT (Income & Receivables)</span><span className="font-bold text-emerald-700">{fmt(summary.outputVat)}</span></div>
          <div className="flex justify-between text-xs border-b pb-2"><span>Input VAT (Expenses & Payables)</span><span className="font-bold text-blue-700">{fmt(summary.inputVat)}</span></div>
          <div className="flex justify-between text-sm font-bold pt-1"><span>Net VAT Payable</span><span className="text-purple-700">{fmt(summary.netVatPayable)}</span></div>
        </div>
      )}

      {/* TAB 8: BUDGETS */}
      {activeTab === 'budgets' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink-900">Monthly Budgets vs Actual Expenses</h2>
            <Button variant="brass" onClick={() => openNewEntry('budget')}><Plus size={14} /> Set Category Budget</Button>
          </div>
          <div className="overflow-auto rounded-xl border border-ink-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-ink-50 text-[11px] uppercase text-ink-600 border-b">
                <tr><th className="px-3 py-2">Category</th><th className="px-3 py-2 text-right">Budgeted</th><th className="px-3 py-2 text-right">Actual</th><th className="px-3 py-2 text-right">Variance</th></tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {budgetComparison.map((b) => (
                  <tr key={b._id}>
                    <td className="px-3 py-2 font-semibold">{b.category}</td>
                    <td className="px-3 py-2 text-right">{fmt(b.budgeted)}</td>
                    <td className="px-3 py-2 text-right">{fmt(b.actual)}</td>
                    <td className={`px-3 py-2 text-right font-bold ${b.variance >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{fmt(b.variance)}</td>
                  </tr>
                ))}
                {budgetComparison.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-ink-400">No budgets configured yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Entry Modal */}
      <Modal open={entryModalOpen} onClose={() => setEntryModalOpen(false)} title={`New ${entryForm.entryType.toUpperCase()} Entry`}>
        <form onSubmit={handleSaveEntry} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">Date</label>
              <input type="date" value={entryForm.date} onChange={(e) => setEntryForm({ ...entryForm, date: e.target.value })} className="w-full rounded-lg border px-2.5 py-1.5" required />
            </div>
            <div>
              <label className="block font-semibold mb-1">{['budget', 'revenue', 'expense'].includes(entryForm.entryType) ? 'Category' : 'Party / Name'}</label>
              {['budget', 'revenue', 'expense'].includes(entryForm.entryType) ? (
                <input type="text" value={entryForm.category} onChange={(e) => setEntryForm({ ...entryForm, category: e.target.value })} placeholder="e.g. Sales, Utilities, Rent" className="w-full rounded-lg border px-2.5 py-1.5" required />
              ) : (
                <input type="text" value={entryForm.partyName} onChange={(e) => setEntryForm({ ...entryForm, partyName: e.target.value })} placeholder="Supplier / Customer" className="w-full rounded-lg border px-2.5 py-1.5" />
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">Amount (ETB) *</label>
              <input type="number" min="0" step="0.01" value={entryForm.amount} onChange={(e) => setEntryForm({ ...entryForm, amount: e.target.value })} className="w-full rounded-lg border px-2.5 py-1.5" required />
            </div>
            <div>
              <label className="block font-semibold mb-1">VAT Amount (ETB)</label>
              <input type="number" min="0" step="0.01" value={entryForm.vatAmount} onChange={(e) => setEntryForm({ ...entryForm, vatAmount: e.target.value })} className="w-full rounded-lg border px-2.5 py-1.5" />
            </div>
          </div>
          {(entryForm.entryType === 'revenue' || entryForm.entryType === 'expense') && cashAccounts.length > 0 && (
            <div>
              <label className="block font-semibold mb-1">{entryForm.entryType === 'revenue' ? 'Deposit To Account' : 'Pay From Account'}</label>
              <select
                value={entryForm.entryType === 'revenue' ? entryForm.debitAccount : entryForm.creditAccount}
                onChange={(e) =>
                  setEntryForm({
                    ...entryForm,
                    [entryForm.entryType === 'revenue' ? 'debitAccount' : 'creditAccount']: e.target.value,
                  })
                }
                className="w-full rounded-lg border px-2.5 py-1.5 bg-white"
              >
                {cashAccounts.map((a) => (
                  <option key={a._id} value={a._id}>{a.code} — {a.name} ({fmt(a.balance)})</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block font-semibold mb-1">Description</label>
            <input type="text" value={entryForm.description} onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })} className="w-full rounded-lg border px-2.5 py-1.5" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setEntryModalOpen(false)}>Cancel</Button>
            <Button variant="brass" type="submit">Save</Button>
          </div>
        </form>
      </Modal>

      {/* New Account Modal */}
      <Modal open={accountModalOpen} onClose={() => setAccountModalOpen(false)} title="Add Bank / Cash / Ledger Account">
        <form onSubmit={handleSaveAccount} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">Account Code *</label>
              <input type="text" value={accountForm.code} onChange={(e) => setAccountForm({ ...accountForm, code: e.target.value })} placeholder="e.g. 1040" className="w-full rounded-lg border px-2.5 py-1.5" required />
            </div>
            <div>
              <label className="block font-semibold mb-1">Account Name *</label>
              <input type="text" value={accountForm.name} onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })} placeholder="e.g. Awash Bank" className="w-full rounded-lg border px-2.5 py-1.5" required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">Type</label>
              <select value={accountForm.type} onChange={(e) => setAccountForm({ ...accountForm, type: e.target.value })} className="w-full rounded-lg border px-2.5 py-1.5 bg-white">
                <option value="Asset">Asset</option>
                <option value="Liability">Liability</option>
                <option value="Equity">Equity</option>
                <option value="Revenue">Revenue</option>
                <option value="Expense">Expense</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Opening Balance (ETB)</label>
              <input type="number" step="0.01" value={accountForm.balance} onChange={(e) => setAccountForm({ ...accountForm, balance: e.target.value })} className="w-full rounded-lg border px-2.5 py-1.5" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setAccountModalOpen(false)}>Cancel</Button>
            <Button variant="brass" type="submit">Create Account</Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal open={Boolean(payModalEntry)} onClose={() => setPayModalEntry(null)} title="Record Payment">
        <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Payment Amount (ETB) *</label>
            <input type="number" min="0.01" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full rounded-lg border px-2.5 py-1.5" required />
          </div>
          <div>
            <label className="block font-semibold mb-1">Cash / Bank Account</label>
            <select value={payAccountId} onChange={(e) => setPayAccountId(e.target.value)} className="w-full rounded-lg border px-2.5 py-1.5 bg-white">
              {cashAccounts.map((a) => (
                <option key={a._id} value={a._id}>{a.code} — {a.name} ({fmt(a.balance)})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Payment Method</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full rounded-lg border px-2.5 py-1.5 bg-white">
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Check">Check</option>
              <option value="Mobile Money">Mobile Money</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setPayModalEntry(null)}>Cancel</Button>
            <Button variant="brass" type="submit">Confirm Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
