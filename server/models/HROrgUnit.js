const mongoose = require('mongoose');

const hrOrgUnitSchema = new mongoose.Schema(
  {
    unitType: {
      type: String,
      enum: ['Organization', 'Branch', 'Department', 'Position'],
      required: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, trim: true, default: '', maxlength: 40 },
    parentName: { type: String, trim: true, default: '' },
    headName: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

hrOrgUnitSchema.index({ unitType: 1, name: 1 });

module.exports = mongoose.model('HROrgUnit', hrOrgUnitSchema);
