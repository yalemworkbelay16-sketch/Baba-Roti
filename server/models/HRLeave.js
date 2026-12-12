const mongoose = require('mongoose');

const hrLeaveSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    employeeName: { type: String, required: true, trim: true },
    department: { type: String, trim: true, default: '' },
    leaveType: {
      type: String,
      enum: ['annual', 'sick', 'unpaid', 'emergency', 'maternity'],
      default: 'annual',
    },
    startDate: { type: String, required: true, trim: true }, // YYYY-MM-DD
    endDate: { type: String, required: true, trim: true },   // YYYY-MM-DD
    days: { type: Number, required: true, min: 1, default: 1 },
    reason: { type: String, trim: true, default: '', maxlength: 500 },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByName: { type: String, trim: true, default: '' },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, default: '', maxlength: 300 },
  },
  { timestamps: true }
);

hrLeaveSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('HRLeave', hrLeaveSchema);
