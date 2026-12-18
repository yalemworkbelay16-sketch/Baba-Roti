const mongoose = require('mongoose');

const purchaseRequestItemSchema = new mongoose.Schema(
  {
    material: { type: mongoose.Schema.Types.ObjectId, ref: 'RawMaterial', required: true },
    materialName: { type: String, trim: true, default: '' },
    unit: { type: String, trim: true, default: '' },
    requestedQty: { type: Number, required: true, min: 0.01 },
    estimatedUnitCost: { type: Number, default: 0, min: 0 },
    note: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const purchaseRequestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, required: true, unique: true, trim: true },
    items: {
      type: [purchaseRequestItemSchema],
      required: true,
      validate: (v) => Array.isArray(v) && v.length > 0,
    },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    requestedByName: { type: String, trim: true, default: '' },
    assignedApprover: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedApprovers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    assignedApproverName: { type: String, trim: true, default: '' },
    neededDate: { type: Date, default: Date.now },
    reason: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'converted'],
      default: 'pending',
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, trim: true, default: '' },
    approvedAt: { type: Date, default: null },
    approvalNote: { type: String, trim: true, default: '' },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedByName: { type: String, trim: true, default: '' },
    rejectedAt: { type: Date, default: null },
    rejectedReason: { type: String, trim: true, default: '' },
    linkedPurchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', default: null },
    linkedPurchases: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Purchase' }],
    linkedTransactions: [
      {
        transaction: { type: mongoose.Schema.Types.ObjectId, ref: 'StockTransaction', default: null },
        voucherType: { type: String, trim: true, default: '' },
        voucherNo: { type: String, trim: true, default: '' },
        recordedAt: { type: Date, default: Date.now },
        recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        recordedByName: { type: String, trim: true, default: '' },
      },
    ],
  },
  { timestamps: true }
);

purchaseRequestSchema.index({ createdAt: -1 });
purchaseRequestSchema.index({ status: 1 });

module.exports = mongoose.model('PurchaseRequest', purchaseRequestSchema);
