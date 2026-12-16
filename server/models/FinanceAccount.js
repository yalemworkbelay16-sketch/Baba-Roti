const mongoose = require('mongoose');

const financeAccountSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true, unique: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'],
      required: true,
    },
    subType: {
      type: String,
      enum: ['Cash', 'Bank', 'Petty Cash', 'Receivable', 'Payable', 'COGS', 'Operating', 'Tax', 'General'],
      default: 'General',
    },
    balance: { type: Number, default: 0 },
    bankName: { type: String, trim: true, default: '' },
    accountNumber: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FinanceAccount', financeAccountSchema);
