const asyncHandler = require('express-async-handler');
const FinanceAccount = require('../models/FinanceAccount');
const FinanceEntry = require('../models/FinanceEntry');
const SalesRecord = require('../models/SalesRecord');
const POSOrder = require('../models/POSOrder');
const Purchase = require('../models/Purchase');
const Expense = require('../models/Expense');
const HRPayroll = require('../models/HRPayroll');

const DEFAULT_ACCOUNTS = [
  { code: '1010', name: 'Main Cash Drawer', type: 'Asset', subType: 'Cash', balance: 0 },
  { code: '1020', name: 'Petty Cash Float', type: 'Asset', subType: 'Petty Cash', balance: 0 },
  { code: '1030', name: 'CBE Business Bank Account', type: 'Asset', subType: 'Bank', bankName: 'Commercial Bank of Ethiopia', balance: 0 },
  { code: '1200', name: 'Accounts Receivable', type: 'Asset', subType: 'Receivable', balance: 0 },
  { code: '2010', name: 'Accounts Payable (Suppliers)', type: 'Liability', subType: 'Payable', balance: 0 },
  { code: '2200', name: 'VAT Payable (Net)', type: 'Liability', subType: 'Tax', balance: 0 },
  { code: '3000', name: 'Owner Equity', type: 'Equity', subType: 'General', balance: 0 },
  { code: '4000', name: 'Restaurant & Digital Menu Sales', type: 'Revenue', subType: 'General', balance: 0 },
  { code: '5000', name: 'Cost of Goods Sold (COGS)', type: 'Expense', subType: 'COGS', balance: 0 },
  { code: '6000', name: 'Overhead & Operating Expenses', type: 'Expense', subType: 'Operating', balance: 0 },
  { code: '6100', name: 'Payroll & Staff Salaries', type: 'Expense', subType: 'Operating', balance: 0 },
];

const ensureDefaultAccounts = async () => {
  const count = await FinanceAccount.countDocuments();
  if (count === 0) {
    await FinanceAccount.insertMany(DEFAULT_ACCOUNTS);
  }
};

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

  const saleQuery = Object.keys(dateFilter).length ? { saleDate: dateFilter } : {};
  const posQuery = Object.keys(dateFilter).length ? { createdAt: dateFilter } : {};
  const purchaseQuery = Object.keys(dateFilter).length ? { purchaseDate: dateFilter } : {};
  const expenseQuery = Object.keys(dateFilter).length ? { date: dateFilter } : {};

  const [sales, posOrders, purchases, overheads, payrolls, accounts, entries] = await Promise.all([
    SalesRecord.find(saleQuery).select('totalRevenue grandTotal totalTax').lean(),
    POSOrder.find(posQuery).select('totalAmount vatAmount status').lean(),
    Purchase.find(purchaseQuery).select('totalAmount vatAmount').lean(),
    Expense.find(expenseQuery).select('amount category').lean(),
    HRPayroll.find({}).select('netPay baseSalary').lean(),
    FinanceAccount.find({ isActive: true }).sort({ code: 1 }).lean(),
    FinanceEntry.find(Object.keys(dateFilter).length ? { date: dateFilter } : {}).sort({ date: -1 }).lean(),
  ]);

  const salesRev = sales.reduce((s, x) => s + (Number(x.grandTotal || x.totalRevenue) || 0), 0);
  const posRev = posOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((s, x) => s + (Number(x.totalAmount) || 0), 0);
  const totalRevenue = salesRev + posRev;
  const outputVat =
    sales.reduce((s, x) => s + (Number(x.totalTax) || 0), 0) +
    posOrders.reduce((s, x) => s + (Number(x.vatAmount) || 0), 0);
  const totalPurchases = purchases.reduce((s, x) => s + (Number(x.totalAmount) || 0), 0);
  const inputVat = purchases.reduce((s, x) => s + (Number(x.vatAmount) || 0), 0);
  const totalOverhead = overheads.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const totalPayroll = payrolls.reduce((s, x) => s + (Number(x.netPay) || 0), 0);

  const netProfit = totalRevenue - totalPurchases - totalOverhead - totalPayroll;
  const netVatPayable = Math.max(0, outputVat - inputVat);

  const payables = entries.filter((e) => e.entryType === 'payable');
  const receivables = entries.filter((e) => e.entryType === 'receivable');
  const budgets = entries.filter((e) => e.entryType === 'budget');

  const totalPayablesPending = payables.reduce((s, e) => s + Math.max(0, (e.amount || 0) - (e.paidAmount || 0)), 0);
  const totalReceivablesPending = receivables.reduce((s, e) => s + Math.max(0, (e.amount || 0) - (e.paidAmount || 0)), 0);
  const totalCashAndBank = accounts
    .filter((a) => ['Cash', 'Bank', 'Petty Cash'].includes(a.subType))
    .reduce((s, a) => s + (Number(a.balance) || 0), 0);

  const overheadByCategory = {};
  for (const oh of overheads) {
    const cat = oh.category || 'General';
    overheadByCategory[cat] = (overheadByCategory[cat] || 0) + (Number(oh.amount) || 0);
  }

  const budgetComparison = budgets.map((b) => {
    const actual = overheadByCategory[b.category] || 0;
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
      totalPurchases,
      totalOverhead,
      totalPayroll,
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

  res.status(201).json(entry);
});

const recordPayment = asyncHandler(async (req, res) => {
  const { paymentAmount, paymentMethod } = req.body;
  const entry = await FinanceEntry.findById(req.params.id);
  if (!entry) return res.status(404).json({ message: 'Finance entry not found' });

  const addPay = Math.max(0, Number(paymentAmount) || 0);
  entry.paidAmount = Math.min(entry.amount, (entry.paidAmount || 0) + addPay);
  if (paymentMethod) entry.paymentMethod = paymentMethod;
  entry.status = entry.paidAmount >= entry.amount ? 'Paid' : entry.paidAmount > 0 ? 'Partial' : 'Pending';
  await entry.save();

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
