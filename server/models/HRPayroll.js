const mongoose = require('mongoose');

const hrPayrollSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    employeeName: { type: String, required: true, trim: true },
    department: { type: String, trim: true, default: '' },
    position: { type: String, trim: true, default: '' },
    month: { type: String, required: true, trim: true }, // YYYY-MM
    baseSalary: { type: Number, default: 0, min: 0 },
    serviceChargeShare: { type: Number, default: 0, min: 0 },
    overtimePay: { type: Number, default: 0, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    advance: { type: Number, default: 0, min: 0 },
    netPay: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['draft', 'approved', 'paid'],
      default: 'draft',
    },
    paidAt: { type: Date, default: null },
    notes: { type: String, trim: true, default: '', maxlength: 300 },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

hrPayrollSchema.index({ employee: 1, month: 1 }, { unique: true });
hrPayrollSchema.index({ month: -1 });

module.exports = mongoose.model('HRPayroll', hrPayrollSchema);
