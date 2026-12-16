const mongoose = require('mongoose');

const financeEntrySchema = new mongoose.Schema(
  {
    entryType: {
      type: String,
      enum: ['journal', 'payable', 'receivable', 'cash_transfer', 'budget', 'revenue', 'expense'],
      required: true,
    },
    reference: { type: String, trim: true, default: '' },
    date: { type: Date, default: Date.now },
    dueDate: { type: Date, default: null },
    partyName: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: 'General' },
    description: { type: String, trim: true, default: '' },
    amount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    vatAmount: { type: Number, default: 0, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['Cash', 'Bank Transfer', 'Check', 'Mobile Money', 'Credit', 'Internal'],
      default: 'Cash',
    },
    debitAccount: { type: String, trim: true, default: '' },
    creditAccount: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['Pending', 'Partial', 'Paid', 'Posted', 'Overdue'],
      default: 'Posted',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FinanceEntry', financeEntrySchema);
