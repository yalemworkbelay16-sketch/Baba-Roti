const mongoose = require('mongoose');

const hrRecordSchema = new mongoose.Schema(
  {
    recordType: {
      type: String,
      enum: ['performance', 'training', 'disciplinary', 'safety'],
      required: true,
    },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    employeeName: { type: String, required: true, trim: true },
    department: { type: String, trim: true, default: '' },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    rating: { type: Number, min: 1, max: 5, default: 5 },
    effectiveDate: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['open', 'completed', 'in_progress', 'closed'],
      default: 'completed',
    },
    notes: { type: String, trim: true, default: '', maxlength: 800 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdByName: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

hrRecordSchema.index({ recordType: 1, createdAt: -1 });

module.exports = mongoose.model('HRRecord', hrRecordSchema);
