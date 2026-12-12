const mongoose = require('mongoose');

const hrAttendanceSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    employeeName: { type: String, required: true, trim: true },
    department: { type: String, trim: true, default: '' },
    date: { type: String, required: true, trim: true }, // YYYY-MM-DD
    shift: {
      type: String,
      enum: ['Morning', 'Afternoon', 'Evening', 'Full Day'],
      default: 'Full Day',
    },
    status: {
      type: String,
      enum: ['present', 'late', 'absent', 'half_day', 'leave'],
      default: 'present',
    },
    checkIn: { type: String, trim: true, default: '08:00' },
    checkOut: { type: String, trim: true, default: '17:00' },
    notes: { type: String, trim: true, default: '', maxlength: 300 },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    recordedByName: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

hrAttendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
hrAttendanceSchema.index({ date: -1 });

module.exports = mongoose.model('HRAttendance', hrAttendanceSchema);
