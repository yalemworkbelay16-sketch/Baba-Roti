const mongoose = require('mongoose');

const acknowledgementSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    userRole: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const attachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    name: { type: String, default: 'Attachment' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const reactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    emoji: { type: String, enum: ['👍', '❤️', '👏', '🔥', '✅'], default: '👍' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const forwardSchema = new mongoose.Schema(
  {
    fromUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fromUserName: { type: String, default: '' },
    toUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    toUserNames: [{ type: String }],
    note: { type: String, default: '', trim: true, maxlength: 500 },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const replySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    userRole: { type: String, default: '' },
    message: { type: String, default: '', trim: true, maxlength: 1500 },
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    attachments: [attachmentSchema],
    replyTo: { type: mongoose.Schema.Types.ObjectId, default: null },
    replyToName: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    priority: {
      type: String,
      enum: ['urgent', 'medium', 'normal'],
      default: 'normal',
    },
    category: {
      type: String,
      enum: ['notice', 'appreciation', 'question', 'activity_reminder', 'weekly_digest'],
      default: 'notice',
    },
    weeklyDigestSnapshot: {
      totalProducts: { type: Number, default: 0 },
      hasRecipeCount: { type: Number, default: 0 },
      noRecipeCount: { type: Number, default: 0 },
      noRecipeItems: [{ name: String, code: String, category: String }],
      totalMaterials: { type: Number, default: 0 },
      outOfStockCount: { type: Number, default: 0 },
      lowStockCount: { type: Number, default: 0 },
      outOfStockItems: [{ name: String, unit: String, station: String }],
      lowStockItems: [{ name: String, currentStock: Number, reorderLevel: Number, unit: String }],
      topPerformers: [{ userId: mongoose.Schema.Types.ObjectId, name: String, role: String, actionsCount: Number }],
      includeRecipes: { type: Boolean, default: true },
      includeStock: { type: Boolean, default: true },
      includePerformers: { type: Boolean, default: true },
    },
    inactiveSnapshot: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        name: { type: String, trim: true, default: '' },
        role: { type: String, trim: true, default: '' },
        neverLoggedIn: { type: Boolean, default: false },
        daysInactive: { type: Number, default: 0 },
        lastSeenAt: { type: Date, default: null },
      },
    ],
    questionMood: { type: String, trim: true, default: '' },
    questionStatus: {
      type: String,
      enum: ['', 'open', 'answered', 'pending', 'resolved'],
      default: '',
    },
    questionPendingReason: { type: String, trim: true, default: '', maxlength: 500 },
    questionResolvedAt: { type: Date, default: null },
    questionResolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    questionResolvedByName: { type: String, trim: true, default: '' },
    awardBadge: { type: String, trim: true, default: '' },
    honorees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    audienceType: {
      type: String,
      enum: ['all', 'specific'],
      default: 'all',
    },
    targetUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    requireAcknowledge: { type: Boolean, default: false },
    showOnLogin: { type: Boolean, default: true },
    pinned: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    activeDate: { type: String, trim: true, default: '' }, // optional YYYY-MM-DD
    expiresAt: { type: Date, default: null },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    postedByName: { type: String, trim: true, default: 'System Administrator' },
    postedByRole: { type: String, trim: true, default: 'admin' },
    attachments: [attachmentSchema],
    acknowledgedBy: [acknowledgementSchema],
    reactions: [reactionSchema],
    forwards: [forwardSchema],
    replies: [replySchema],
  },
  { timestamps: true }
);

announcementSchema.index({ isActive: 1, pinned: -1, createdAt: -1 });
announcementSchema.index({ priority: 1, createdAt: -1 });
announcementSchema.index({ targetUsers: 1 });
announcementSchema.index({ mentions: 1 });

module.exports = mongoose.model('Announcement', announcementSchema);
