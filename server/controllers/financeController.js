const asyncHandler = require('express-async-handler');
const FinanceAccount = require('../models/FinanceAccount');
const FinanceEntry = require('../models/FinanceEntry');

const DEFAULT_ACCOUNTS = [
  { code: '1010', name: 'Main Cash Drawer', type: 'Asset', subType: 'Cash', balance: 0 },
  { code: '1020', name: 'Petty Cash Float', type: 'Asset', subType: 'Petty Cash', balance: 0 },
  { code: '1030', name: 'CBE Business Bank Account', type: 'Asset', subType: 'Bank', bankName: 'Commercial Bank of Ethiopia', balance: 0 },
  { code: '1200', name: 'Accounts Receivable', type: 'Asset', subType: 'Receivable', balance: 0 },
  { code: '2010', name: 'Accounts Payable (Suppliers)', type: 'Liability', subType: 'Payable', balance: 0 },
  { code: '2200', name: 'VAT Payable (Net)', type: 'Liability', subType: 'Tax', balance: 0 },
  { code: '3000', name: 'Owner Equity', type: 'Equity', subType: 'General', balance: 0 },
  { code: '4000', name: 'Sales & Service Revenue', type: 'Revenue', subType: 'General', balance: 0 },
  { code: '5000', name: 'Cost of Goods Sold (COGS)', type: 'Expense', subType: 'COGS', balance: 0 },
  { code: '6000', name: 'Operating & Overhead Expenses', type: 'Expense', subType: 'Operating', balance: 0 },
  { code: '6100', name: 'Payroll & Staff Salaries', type: 'Expense', subType: 'Operating', balance: 0 },
];

const ensureDefaultAccounts = async () => {
  const count = await FinanceAccount.countDocuments();
  if (count === 0) {
    await FinanceAccount.insertMany(DEFAULT_ACCOUNTS);
  }
};

// Standalone ERP Finance Dashboard (independent from other modules until auto-sync is enabled)
const getFinanceDashboard = asyncHandler(async (req, res) => {
  await ensureDefaultAccounts();

  const { startDate, endDate } = req.query;
  const dateFilter = {};
  if (startDate || endDate) {
    dateFilter.$gte = startDate ? new Date(startDate) : new Date('2020-01-01');
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.$lte = end;
    }
  }

  const entryQuery = Object.keys(dateFilter).length ? { date: dateFilter } : {};

  const [accounts, entries] = await Promise.all([
    FinanceAccount.find({ isActive: true }).sort({ code: 1 }).lean(),
    FinanceEntry.find(entryQuery).sort({ date: -1 }).lean(),
  ]);

  const revenues = entries.filter((e) => e.entryType === 'revenue');
  const expenses = entries.filter((e) => e.entryType === 'expense');
  const payables = entries.filter((e) => e.entryType === 'payable');
  const receivables = entries.filter((e) => e.entryType === 'receivable');
  const budgets = entries.filter((e) => e.entryType === 'budget');

  const totalRevenue = revenues.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const totalExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const outputVat = [...revenues, ...receivables].reduce((s, e) => s + (Number(e.vatAmount) || 0), 0);
  const inputVat = [...expenses, ...payables].reduce((s, e) => s + (Number(e.vatAmount) || 0), 0);

  const netProfit = totalRevenue - totalExpenses;
  const netVatPayable = Math.max(0, outputVat - inputVat);

  const totalPayablesPending = payables.reduce((s, e) => s + Math.max(0, (e.amount || 0) - (e.paidAmount || 0)), 0);
  const totalReceivablesPending = receivables.reduce((s, e) => s + Math.max(0, (e.amount || 0) - (e.paidAmount || 0)), 0);
  const totalCashAndBank = accounts
    .filter((a) => ['Cash', 'Bank', 'Petty Cash'].includes(a.subType))
    .reduce((s, a) => s + (Number(a.balance) || 0), 0);

  const expenseByCategory = {};
  for (const ex of expenses) {
    const cat = ex.category || 'General';
    expenseByCategory[cat] = (expenseByCategory[cat] || 0) + (Number(ex.amount) || 0);
  }

  const budgetComparison = budgets.map((b) => {
    const actual = expenseByCategory[b.category] || 0;
    return {
      _id: b._id,
      category: b.category,
      budgeted: b.amount,
      actual,
      variance: b.amount - actual,
    };
  });

  res.json({
    summary: {
      totalRevenue,
      totalExpenses,
      netProfit,
      outputVat,
      inputVat,
      netVatPayable,
      totalPayablesPending,
      totalReceivablesPending,
      totalCashAndBank,
    },
    accounts,
    entries,
    budgetComparison,
  });
});

const getAccounts = asyncHandler(async (req, res) => {
  await ensureDefaultAccounts();
  const accounts = await FinanceAccount.find({ isActive: true }).sort({ code: 1 }).lean();
  res.json(accounts);
});

const createAccount = asyncHandler(async (req, res) => {
  const { code, name, type, subType, balance, bankName, accountNumber } = req.body;
  const account = await FinanceAccount.create({
    code,
    name,
    type,
    subType: subType || 'General',
    balance: Number(balance) || 0,
    bankName: bankName || '',
    accountNumber: accountNumber || '',
  });
  res.status(201).json(account);
});

const updateAccount = asyncHandler(async (req, res) => {
  const account = await FinanceAccount.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!account) return res.status(404).json({ message: 'Account not found' });
  res.json(account);
});

const createEntry = asyncHandler(async (req, res) => {
  const {
    entryType,
    reference,
    date,
    dueDate,
    partyName,
    category,
    description,
    amount,
    vatAmount,
    paymentMethod,
    debitAccount,
    creditAccount,
  } = req.body;

  const numAmount = Math.max(0, Number(amount) || 0);
  const status = entryType === 'payable' || entryType === 'receivable' ? 'Pending' : 'Posted';

  const entry = await FinanceEntry.create({
    entryType,
    reference: reference || `FIN-${Date.now().toString().slice(-6)}`,
    date: date ? new Date(date) : new Date(),
    dueDate: dueDate ? new Date(dueDate) : null,
    partyName: partyName || '',
    category: category || 'General',
    description: description || '',
    amount: numAmount,
    paidAmount: 0,
    vatAmount: Math.max(0, Number(vatAmount) || 0),
    paymentMethod: paymentMethod || 'Cash',
    debitAccount: debitAccount || '',
    creditAccount: creditAccount || '',
    status,
    createdBy: req.user?._id || null,
  });

  // Update Cash/Bank account balance automatically for standalone revenue/expense entries if debitAccount/creditAccount is an account ID
  if (entryType === 'revenue' && debitAccount) {
    await FinanceAccount.findByIdAndUpdate(debitAccount, { $inc: { balance: numAmount } }).catch(() => {});
  } else if (entryType === 'expense' && creditAccount) {
    await FinanceAccount.findByIdAndUpdate(creditAccount, { $inc: { balance: -numAmount } }).catch(() => {});
  }

  res.status(201).json(entry);
});

const recordPayment = asyncHandler(async (req, res) => {
  const { paymentAmount, paymentMethod, accountId } = req.body;
  const entry = await FinanceEntry.findById(req.params.id);
  if (!entry) return res.status(404).json({ message: 'Finance entry not found' });

  const addPay = Math.max(0, Number(paymentAmount) || 0);
  entry.paidAmount = Math.min(entry.amount, (entry.paidAmount || 0) + addPay);
  if (paymentMethod) entry.paymentMethod = paymentMethod;
  entry.status = entry.paidAmount >= entry.amount ? 'Paid' : entry.paidAmount > 0 ? 'Partial' : 'Pending';
  await entry.save();

  if (accountId && addPay > 0) {
    const delta = entry.entryType === 'receivable' ? addPay : -addPay;
    await FinanceAccount.findByIdAndUpdate(accountId, { $inc: { balance: delta } }).catch(() => {});
  }

  res.json(entry);
});

const deleteEntry = asyncHandler(async (req, res) => {
  await FinanceEntry.findByIdAndDelete(req.params.id);
  res.json({ message: 'Entry deleted' });
});

module.exports = {
  getFinanceDashboard,
  getAccounts,
  createAccount,
  updateAccount,
  createEntry,
  recordPayment,
  deleteEntry,
};
