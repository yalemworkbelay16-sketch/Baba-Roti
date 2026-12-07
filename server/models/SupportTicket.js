const mongoose = require('mongoose');

const supportMessageSchema = new mongoose.Schema(
  {
    sender: { type: String, enum: ['user', 'admin'], required: true },
    senderName: { type: String, trim: true, default: '' },
    text: { type: String, required: true, trim: true, maxlength: 1500 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const supportTicketSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    email: { type: String, trim: true, lowercase: true, default: '', maxlength: 160 },
    question: { type: String, required: true, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved'],
      default: 'open',
    },
    adminReply: { type: String, trim: true, default: '', maxlength: 1500 },
    messages: { type: [supportMessageSchema], default: [] },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedByName: { type: String, trim: true, default: '' },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

supportTicketSchema.index({ status: 1, createdAt: -1 });
supportTicketSchema.index({ phone: 1, createdAt: -1 });
supportTicketSchema.index({ email: 1, createdAt: -1 });

module.exports = mongoose.model('SupportTicket', supportTicketSchema);
