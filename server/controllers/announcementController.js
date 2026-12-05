const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const Announcement = require('../models/Announcement');
const Notification = require('../models/Notification');
const User = require('../models/User');
const notify = require('../utils/notificationHelper');
const tg = require('../utils/telegramNotifier');
const { logActivity } = require('../utils/activityLogger');

const PRIORITY_RANK = { urgent: 0, medium: 1, normal: 2 };

function isAdminOrDev(user) {
  return ['admin', 'dev', 'operation_manager'].includes(String(user?.role || '').toLowerCase());
}

function getLocalDateKey(val = new Date()) {
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isAnnouncementCurrentlyValid(doc) {
  if (!doc || doc.isActive === false) return false;
  if (doc.expiresAt && new Date(doc.expiresAt).getTime() < Date.now()) return false;
  return true;
}

function canUserSeeAnnouncement(doc, user) {
  if (!doc || !user) return false;
  if (isAdminOrDev(user)) return true;
  const uid = String(user._id);
  if (doc.postedBy && String(doc.postedBy?._id || doc.postedBy) === uid) return true;
  if (doc.audienceType === 'all') return true;
  const inTargets = (doc.targetUsers || []).some((u) => String(u?._id || u) === uid);
  const inMentions = (doc.mentions || []).some((u) => String(u?._id || u) === uid);
  const inHonorees = (doc.honorees || []).some((u) => String(u?._id || u) === uid);
  return inTargets || inMentions || inHonorees;
}

function sortAnnouncements(list) {
  return [...list].sort((a, b) => {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function formatForUser(doc, userId) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  const uid = String(userId || '');
  const ackEntry = (obj.acknowledgedBy || []).find((a) => String(a.user) === uid);
  return {
    ...obj,
    isAcknowledged: Boolean(ackEntry),
    acknowledgedAt: ackEntry?.at || null,
    isMentioned: (obj.mentions || []).some((u) => String(u?._id || u) === uid),
    isHonoree: (obj.honorees || []).some((u) => String(u?._id || u) === uid),
    isTargeted:
      obj.audienceType === 'specific' &&
      (obj.targetUsers || []).some((u) => String(u?._id || u) === uid),
  };
}

function formatAttachmentsList(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((a) => a && (a.url || typeof a === 'string'))
    .map((a) => ({
      url: typeof a === 'string' ? a : String(a.url || '').trim(),
      name: a.name ? String(a.name).trim() : 'Attachment',
      mimeType: a.mimeType ? String(a.mimeType).trim() : '',
      size: Number(a.size) || 0,
      uploadedAt: a.uploadedAt ? new Date(a.uploadedAt) : new Date(),
    }))
    .filter((a) => Boolean(a.url));
}

function sanitizeIdArray(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const val of arr) {
    const idStr = String(val?._id || val || '').trim();
    if (mongoose.Types.ObjectId.isValid(idStr) && !seen.has(idStr)) {
      seen.add(idStr);
      out.push(new mongoose.Types.ObjectId(idStr));
    }
  }
  return out;
}

/**
 * Extract additional mentioned users when @Name appears in message text
 */
async function resolveInlineMentions(message, explicitIds = []) {
  const ids = sanitizeIdArray(explicitIds);
  const idSet = new Set(ids.map((id) => String(id)));

  if (message && String(message).includes('@')) {
    const activeUsers = await User.find({ isActive: { $ne: false } })
      .select('_id name')
      .lean();
    const lowerMsg = String(message).toLowerCase();
    for (const u of activeUsers) {
      const name = String(u.name || '').trim();
      if (!name) continue;
      if (lowerMsg.includes(`@${name.toLowerCase()}`)) {
        const uid = String(u._id);
        if (!idSet.has(uid)) {
          idSet.add(uid);
          ids.push(u._id);
        }
      }
    }
  }
  return ids;
}

// ── GET /api/announcements/staff-options ──────────────────────────────
const getStaffOptions = asyncHandler(async (req, res) => {
  if (!isAdminOrDev(req.user)) {
    res.status(403);
    throw new Error('Only System Admin or System Developer can manage Information Portal.');
  }
  const users = await User.find({ isActive: { $ne: false } })
    .select('_id name email role department assignedStation avatar isOnline')
    .sort({ name: 1 })
    .lean();
  res.json(users);
});

// ── GET /api/announcements/portal ─────────────────────────────────────
const getPortalAnnouncements = asyncHandler(async (req, res) => {
  const { scope = 'feed', priority = '' } = req.query;
  const adminManage = scope === 'manage' && isAdminOrDev(req.user);
  const uid = String(req.user._id);

  const query = {};
  if (!adminManage) {
    query.isActive = true;
  }
  if (['urgent', 'medium', 'normal'].includes(priority)) {
    query.priority = priority;
  }

  const docs = await Announcement.find(query)
    .populate('targetUsers', 'name role department avatar')
    .populate('mentions', 'name role department avatar')
    .populate('honorees', 'name role department avatar')
    .populate('postedBy', 'name role avatar')
    .populate('replies.mentions', 'name role')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const filtered = adminManage
    ? docs
    : docs.filter((d) => {
      if (!isAnnouncementCurrentlyValid(d)) return false;
      // Question authors always see their own questions
      if (d.category === 'question' && d.postedBy && String(d.postedBy?._id || d.postedBy) === uid) return true;
      return canUserSeeAnnouncement(d, req.user);
    });

  const sorted = sortAnnouncements(filtered).map((d) => formatForUser(d, req.user._id));
  res.json(sorted);
});

// ── GET /api/announcements/pending-enforcement ────────────────────────
const getPendingEnforcement = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const docs = await Announcement.find({
    isActive: true,
    showOnLogin: { $ne: false },
    'acknowledgedBy.user': { $ne: userId },
  })
    .populate('targetUsers', 'name role department avatar')
    .populate('mentions', 'name role department avatar')
    .populate('honorees', 'name role department avatar')
    .populate('postedBy', 'name role avatar')
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();

  const visible = docs.filter((d) => {
    if (!isAnnouncementCurrentlyValid(d)) return false;
    if (d.audienceType === 'all') return true;
    const uid = String(userId);
    const inTargets = (d.targetUsers || []).some((u) => String(u?._id || u) === uid);
    const inMentions = (d.mentions || []).some((u) => String(u?._id || u) === uid);
    const inHonorees = (d.honorees || []).some((u) => String(u?._id || u) === uid);
    return inTargets || inMentions || inHonorees;
  });

  const sorted = sortAnnouncements(visible).map((d) => formatForUser(d, userId));
  res.json(sorted);
});

// ── POST /api/announcements ───────────────────────────────────────────
const createAnnouncement = asyncHandler(async (req, res) => {
  const {
    title,
    message,
    priority = 'normal',
    category = 'notice',
    questionMood = '',
    questionStatus = '',
    awardBadge = '',
    honorees = [],
    audienceType = 'all',
    targetUsers = [],
    mentions = [],
    attachments = [],
    requireAcknowledge,
    showOnLogin = true,
    pinned = false,
    activeDate,
    expiresAt = null,
  } = req.body;

  const normalizedCategory = ['appreciation', 'question'].includes(category) ? category : 'notice';
  if (normalizedCategory !== 'question' && !isAdminOrDev(req.user)) {
    res.status(403);
    throw new Error('Only System Admin or System Developer can post announcements.');
  }

  if (!String(title || '').trim() || !String(message || '').trim()) {
    res.status(400);
    throw new Error(
      normalizedCategory === 'question'
        ? 'Question subject and details are required.'
        : 'Announcement title and message are required.'
    );
  }

  const normalizedPriority = ['urgent', 'medium', 'normal'].includes(priority) ? priority : 'normal';
  const normalizedAudience = audienceType === 'specific' ? 'specific' : 'all';
  const cleanHonorees = normalizedCategory === 'appreciation' ? sanitizeIdArray(honorees) : [];
  const cleanTargets = normalizedAudience === 'specific' ? sanitizeIdArray(targetUsers) : [];
  const cleanMentions = await resolveInlineMentions(message, mentions);
  const cleanAttachments = formatAttachmentsList(attachments);

  if (normalizedCategory === 'appreciation' && cleanHonorees.length === 0 && cleanMentions.length === 0 && cleanTargets.length === 0) {
    res.status(400);
    throw new Error('Please select at least one employee to appreciate.');
  }

  if (normalizedAudience === 'specific' && cleanTargets.length === 0 && cleanMentions.length === 0 && cleanHonorees.length === 0) {
    res.status(400);
    throw new Error('Please select at least one staff member when sending to specific staff.');
  }

  const postedByRoleLabel =
    req.user.role === 'dev'
      ? 'System Developer'
      : req.user.role === 'admin'
        ? 'Administrator'
        : req.user.role || req.user.name;

  const isQuestion = normalizedCategory === 'question';
  const cleanMood = isQuestion ? String(questionMood || 'curious').trim() : '';
  const cleanStatus = isQuestion ? (questionStatus === 'answered' ? 'answered' : 'open') : '';

  const doc = await Announcement.create({
    title: String(title).trim(),
    message: String(message).trim(),
    priority: isQuestion && cleanMood === 'stuck' ? 'medium' : normalizedPriority,
    category: normalizedCategory,
    questionMood: cleanMood,
    questionStatus: cleanStatus,
    awardBadge: normalizedCategory === 'appreciation' ? String(awardBadge || '').trim() : '',
    honorees: cleanHonorees,
    audienceType: normalizedAudience,
    targetUsers: cleanTargets,
    mentions: cleanMentions,
    attachments: cleanAttachments,
    requireAcknowledge: isQuestion
      ? false
      : (requireAcknowledge !== undefined ? Boolean(requireAcknowledge) : normalizedPriority === 'urgent'),
    showOnLogin: isQuestion ? false : (showOnLogin !== undefined ? Boolean(showOnLogin) : true),
    pinned: isAdminOrDev(req.user) ? Boolean(pinned) : false,
    isActive: true,
    activeDate: activeDate !== undefined ? String(activeDate).trim() : getLocalDateKey(),
    expiresAt: expiresAt ? new Date(expiresAt) : null,
    postedBy: req.user._id,
    postedByName: req.user.name || postedByRoleLabel,
    postedByRole: req.user.role || 'staff',
    acknowledgedBy: isQuestion
      ? [{ user: req.user._id, userName: req.user.name || 'Staff', userRole: req.user.role || '', at: new Date() }]
      : [],
  });

  const populated = await Announcement.findById(doc._id)
    .populate('targetUsers', 'name role department avatar')
    .populate('mentions', 'name role department avatar')
    .populate('honorees', 'name role department avatar')
    .populate('postedBy', 'name role avatar')
    .lean();

  // Push in-app Notification so Topbar bell lights up for targeted/honored users (or all staff)
  const recipientSet = new Set([
    ...cleanTargets.map((id) => String(id)),
    ...cleanMentions.map((id) => String(id)),
    ...cleanHonorees.map((id) => String(id)),
  ]);
  const targetUserIds = normalizedAudience === 'specific' ? Array.from(recipientSet) : [];
  const severity = isQuestion
    ? (cleanMood === 'stuck' || cleanMood === 'bug' ? 'warning' : 'info')
    : (normalizedPriority === 'urgent' ? 'error' : normalizedPriority === 'medium' ? 'warning' : 'success');
  const icon = normalizedCategory === 'appreciation'
    ? '🏆'
    : isQuestion
      ? '❓'
      : (normalizedPriority === 'urgent' ? '🚨' : normalizedPriority === 'medium' ? '📢' : '💬');

  notify.push({
    type: 'announcement',
    title: normalizedCategory === 'appreciation'
      ? `🏆 ${populated.title}`
      : isQuestion
        ? `❓ ${req.user.name}: ${populated.title}`
        : `${normalizedPriority === 'urgent' ? 'URGENT: ' : ''}${populated.title}`,
    message: populated.message.slice(0, 180),
    icon,
    link: '/information-portal',
    entityId: populated._id,
    severity,
    userId: req.user._id,
    targetUserIds,
  });

  // Send direct Telegram Bot highlight & guidance DM to each mentioned/targeted employee
  // For questions with no specific @mentions yet, automatically notify active Admins/Devs too.
  let tgRecipients = Array.from(recipientSet).filter((id) => id !== String(req.user._id));
  if (isQuestion && tgRecipients.length === 0) {
    const supportStaff = await User.find({
      role: { $in: ['admin', 'dev'] },
      isActive: { $ne: false },
      _id: { $ne: req.user._id },
    })
      .select('_id')
      .lean();
    tgRecipients = supportStaff.map((u) => String(u._id));
  }

  if (tgRecipients.length > 0) {
    tg.notifyAnnouncementRecipientsTelegram({
      announcement: populated,
      recipientUserIds: tgRecipients,
      actorName: req.user.name || postedByRoleLabel,
      actionType: 'mention',
    }).catch(() => { });
  }

  try {
    logActivity(req, {
      action: isQuestion ? 'CREATE_QUESTION' : 'CREATE_ANNOUNCEMENT',
      module: 'Information Portal',
      description: isQuestion
        ? `${req.user.name} asked a question "${populated.title}" (mood: ${cleanMood || 'curious'})`
        : `Posted ${normalizedPriority.toUpperCase()} announcement "${populated.title}" (${normalizedAudience === 'all' ? 'All Employees' : `${recipientSet.size} staff member(s)`})`,
      status: normalizedPriority === 'urgent' ? 'warning' : 'success',
      details: {
        announcementId: populated._id,
        category: normalizedCategory,
        priority: doc.priority,
        audienceType: normalizedAudience,
        targetCount: cleanTargets.length,
        mentionCount: cleanMentions.length,
      },
    });
  } catch (_) { }

  res.status(201).json(formatForUser(populated, req.user._id));
});

// ── PUT /api/announcements/:id ────────────────────────────────────────
const updateAnnouncement = asyncHandler(async (req, res) => {
  const doc = await Announcement.findById(req.params.id);
  if (!doc) {
    res.status(404);
    throw new Error('Announcement not found.');
  }

  const adminDev = isAdminOrDev(req.user);
  const isQuestionAuthor = doc.category === 'question' && doc.postedBy && String(doc.postedBy) === String(req.user._id);
  if (!adminDev && !isQuestionAuthor) {
    res.status(403);
    throw new Error('You do not have permission to edit this post.');
  }

  const {
    title,
    message,
    priority,
    category,
    questionMood,
    questionStatus,
    questionPendingReason,
    awardBadge,
    honorees,
    audienceType,
    targetUsers,
    mentions,
    attachments,
    requireAcknowledge,
    showOnLogin,
    pinned,
    isActive,
    activeDate,
    expiresAt,
  } = req.body;

  if (title !== undefined) doc.title = String(title).trim();
  if (message !== undefined) doc.message = String(message).trim();
  if (questionMood !== undefined && doc.category === 'question') doc.questionMood = String(questionMood).trim();
  if (['open', 'answered', 'pending', 'resolved'].includes(questionStatus) && doc.category === 'question') {
    doc.questionStatus = questionStatus;
    if (questionStatus === 'resolved') {
      doc.questionResolvedAt = new Date();
      doc.questionResolvedBy = req.user._id;
      doc.questionResolvedByName = req.user.name || 'Staff';
      doc.questionPendingReason = '';
    } else if (questionStatus === 'pending') {
      doc.questionPendingReason = String(questionPendingReason || '').trim().slice(0, 500);
      doc.questionResolvedAt = null;
      doc.questionResolvedBy = null;
      doc.questionResolvedByName = '';
    } else {
      // 'open' or 'answered' — clear resolution info
      doc.questionResolvedAt = null;
      doc.questionResolvedBy = null;
      doc.questionResolvedByName = '';
      doc.questionPendingReason = '';
    }
  }
  if (['all', 'specific'].includes(audienceType)) doc.audienceType = audienceType;
  if (targetUsers !== undefined) {
    doc.targetUsers = doc.audienceType === 'specific' ? sanitizeIdArray(targetUsers) : [];
  } else if (doc.audienceType === 'all') {
    doc.targetUsers = [];
  }
  if (mentions !== undefined || message !== undefined) {
    doc.mentions = await resolveInlineMentions(doc.message, mentions !== undefined ? mentions : doc.mentions);
  }
  if (attachments !== undefined) {
    doc.attachments = formatAttachmentsList(attachments);
  }
  if (adminDev) {
    if (['urgent', 'medium', 'normal'].includes(priority)) doc.priority = priority;
    if (['notice', 'appreciation', 'question'].includes(category)) doc.category = category;
    if (awardBadge !== undefined) doc.awardBadge = String(awardBadge).trim();
    if (honorees !== undefined) doc.honorees = sanitizeIdArray(honorees);
    if (requireAcknowledge !== undefined) doc.requireAcknowledge = Boolean(requireAcknowledge);
    if (showOnLogin !== undefined) doc.showOnLogin = Boolean(showOnLogin);
    if (pinned !== undefined) doc.pinned = Boolean(pinned);
    if (isActive !== undefined) doc.isActive = Boolean(isActive);
    if (activeDate !== undefined) doc.activeDate = String(activeDate).trim();
    if (expiresAt !== undefined) doc.expiresAt = expiresAt ? new Date(expiresAt) : null;
  }

  await doc.save();

  const populated = await Announcement.findById(doc._id)
    .populate('targetUsers', 'name role department avatar')
    .populate('mentions', 'name role department avatar')
    .populate('honorees', 'name role department avatar')
    .populate('postedBy', 'name role avatar')
    .populate('replies.mentions', 'name role')
    .lean();

  res.json(formatForUser(populated, req.user._id));
});

// ── GET /api/announcements/chat-staff ─────────────────────────────────
// Lightweight active staff directory so any user can @mention colleagues in replies
const getChatStaffDirectory = asyncHandler(async (req, res) => {
  const users = await User.find({ isActive: { $ne: false } })
    .select('_id name role department')
    .sort({ name: 1 })
    .lean();
  res.json(users);
});

// ── POST /api/announcements/:id/reply ─────────────────────────────────
const addAnnouncementReply = asyncHandler(async (req, res) => {
  const { message = '', mentions = [], attachments = [], replyTo = null, replyToName = '' } = req.body;
  const text = String(message || '').trim();
  const cleanAttachments = formatAttachmentsList(attachments);
  if (!text && cleanAttachments.length === 0) {
    res.status(400);
    throw new Error('Reply message or attachment is required.');
  }

  const doc = await Announcement.findById(req.params.id);
  if (!doc) {
    res.status(404);
    throw new Error('Announcement not found.');
  }

  if (!canUserSeeAnnouncement(doc, req.user)) {
    res.status(403);
    throw new Error('You do not have access to reply to this announcement.');
  }

  const cleanMentions = await resolveInlineMentions(text, mentions);
  doc.replies = doc.replies || [];
  doc.replies.push({
    user: req.user._id,
    userName: req.user.name || 'Staff',
    userRole: req.user.role || '',
    message: text,
    mentions: cleanMentions,
    attachments: cleanAttachments,
    replyTo: mongoose.Types.ObjectId.isValid(String(replyTo || '')) ? replyTo : null,
    replyToName: String(replyToName || '').trim(),
    createdAt: new Date(),
  });
  await doc.save();

  const populated = await Announcement.findById(doc._id)
    .populate('targetUsers', 'name role department avatar')
    .populate('mentions', 'name role department avatar')
    .populate('honorees', 'name role department avatar')
    .populate('postedBy', 'name role avatar')
    .populate('replies.mentions', 'name role')
    .lean();

  // Notify involved users (poster, previous repliers, targeted/mentioned staff) excluding self
  const senderId = String(req.user._id);
  const recipientSet = new Set();
  if (doc.postedBy && String(doc.postedBy) !== senderId) recipientSet.add(String(doc.postedBy));
  cleanMentions.forEach((id) => { if (String(id) !== senderId) recipientSet.add(String(id)); });
  (doc.targetUsers || []).forEach((id) => { if (String(id) !== senderId) recipientSet.add(String(id)); });
  (doc.mentions || []).forEach((id) => { if (String(id) !== senderId) recipientSet.add(String(id)); });
  (doc.replies || []).forEach((r) => { if (r.user && String(r.user) !== senderId) recipientSet.add(String(r.user)); });

  const targetUserIds = doc.audienceType === 'specific' || recipientSet.size > 0
    ? Array.from(recipientSet)
    : [];

  if (doc.audienceType === 'all' || targetUserIds.length > 0) {
    notify.push({
      type: 'announcement',
      title: `Reply on: ${doc.title}`,
      message: `${req.user.name}: ${(text || `Shared ${cleanAttachments.length} attachment(s)`).slice(0, 140)}`,
      icon: '💬',
      link: '/information-portal',
      entityId: doc._id,
      severity: 'info',
      userId: req.user._id,
      targetUserIds: doc.audienceType === 'all' && cleanMentions.length === 0 ? [] : targetUserIds,
    });
  }

  const replyMentionIds = cleanMentions
    .map((id) => String(id))
    .filter((id) => id !== senderId);
  if (replyMentionIds.length > 0) {
    tg.notifyAnnouncementRecipientsTelegram({
      announcement: populated,
      recipientUserIds: replyMentionIds,
      actorName: req.user.name || 'Colleague',
      actionType: 'reply_mention',
      note: text,
    }).catch(() => { });
  }

  res.status(201).json(formatForUser(populated, req.user._id));
});

// ── DELETE /api/announcements/:id/reply/:replyId ──────────────────────
const deleteAnnouncementReply = asyncHandler(async (req, res) => {
  const doc = await Announcement.findById(req.params.id);
  if (!doc) {
    res.status(404);
    throw new Error('Announcement not found.');
  }

  const reply = (doc.replies || []).find((r) => String(r._id) === String(req.params.replyId));
  if (!reply) {
    res.status(404);
    throw new Error('Reply not found.');
  }

  if (!isAdminOrDev(req.user) && String(reply.user) !== String(req.user._id)) {
    res.status(403);
    throw new Error('You can only delete your own reply.');
  }

  doc.replies = doc.replies.filter((r) => String(r._id) !== String(req.params.replyId));
  await doc.save();

  const populated = await Announcement.findById(doc._id)
    .populate('targetUsers', 'name role department avatar')
    .populate('mentions', 'name role department avatar')
    .populate('honorees', 'name role department avatar')
    .populate('postedBy', 'name role avatar')
    .populate('replies.mentions', 'name role')
    .lean();

  res.json(formatForUser(populated, req.user._id));
});

// ── POST /api/announcements/:id/react ─────────────────────────────────
const toggleAnnouncementReaction = asyncHandler(async (req, res) => {
  const ALLOWED_EMOJIS = ['👍', '❤️', '👏', '🔥', '✅'];
  const emoji = ALLOWED_EMOJIS.includes(req.body?.emoji) ? req.body.emoji : '👍';

  const doc = await Announcement.findById(req.params.id);
  if (!doc) {
    res.status(404);
    throw new Error('Announcement not found.');
  }

  if (!canUserSeeAnnouncement(doc, req.user)) {
    res.status(403);
    throw new Error('You do not have access to react to this announcement.');
  }

  doc.reactions = doc.reactions || [];
  const uid = String(req.user._id);
  const existingIdx = doc.reactions.findIndex((r) => String(r.user) === uid);

  if (existingIdx !== -1) {
    if (doc.reactions[existingIdx].emoji === emoji) {
      // Clicking the same reaction toggles it off (unlike)
      doc.reactions.splice(existingIdx, 1);
    } else {
      doc.reactions[existingIdx].emoji = emoji;
      doc.reactions[existingIdx].userName = req.user.name || doc.reactions[existingIdx].userName;
      doc.reactions[existingIdx].at = new Date();
    }
  } else {
    doc.reactions.push({
      user: req.user._id,
      userName: req.user.name || 'Staff',
      emoji,
      at: new Date(),
    });
  }

  await doc.save();

  const populated = await Announcement.findById(doc._id)
    .populate('targetUsers', 'name role department avatar')
    .populate('mentions', 'name role department avatar')
    .populate('honorees', 'name role department avatar')
    .populate('postedBy', 'name role avatar')
    .populate('replies.mentions', 'name role')
    .lean();

  res.json(formatForUser(populated, req.user._id));
});

// ── POST /api/announcements/:id/forward ───────────────────────────────
const forwardAnnouncement = asyncHandler(async (req, res) => {
  const { targetUsers = [], note = '' } = req.body;
  const cleanToIds = sanitizeIdArray(targetUsers);
  if (cleanToIds.length === 0) {
    res.status(400);
    throw new Error('Please select at least one employee to forward to.');
  }

  const doc = await Announcement.findById(req.params.id);
  if (!doc) {
    res.status(404);
    throw new Error('Announcement not found.');
  }

  if (!canUserSeeAnnouncement(doc, req.user)) {
    res.status(403);
    throw new Error('You do not have access to forward this announcement.');
  }

  const recipients = await User.find({ _id: { $in: cleanToIds }, isActive: { $ne: false } })
    .select('_id name')
    .lean();
  if (recipients.length === 0) {
    res.status(400);
    throw new Error('No valid active employees selected.');
  }

  const recipientIds = recipients.map((u) => u._id);
  const recipientNames = recipients.map((u) => u.name);

  // If this announcement was restricted to specific staff, include forwarded staff so they can open & read it
  if (doc.audienceType === 'specific') {
    const existingTargets = new Set((doc.targetUsers || []).map((id) => String(id)));
    recipientIds.forEach((id) => {
      if (!existingTargets.has(String(id))) {
        doc.targetUsers.push(id);
      }
    });
  }

  // Also add to mentions if not already mentioned so it highlights "For You" / forwarded
  doc.forwards = doc.forwards || [];
  doc.forwards.push({
    fromUser: req.user._id,
    fromUserName: req.user.name || 'Staff',
    toUsers: recipientIds,
    toUserNames: recipientNames,
    note: String(note || '').trim(),
    at: new Date(),
  });

  await doc.save();

  const populated = await Announcement.findById(doc._id)
    .populate('targetUsers', 'name role department avatar')
    .populate('mentions', 'name role department avatar')
    .populate('honorees', 'name role department avatar')
    .populate('postedBy', 'name role avatar')
    .populate('replies.mentions', 'name role')
    .lean();

  const notePreview = String(note || '').trim();
  notify.push({
    type: 'announcement',
    title: `Forwarded: ${doc.title}`,
    message: `${req.user.name} forwarded this announcement to you${notePreview ? `: "${notePreview.slice(0, 100)}"` : ''}`,
    icon: '↪️',
    link: '/information-portal',
    entityId: doc._id,
    severity: doc.priority === 'urgent' ? 'error' : doc.priority === 'medium' ? 'warning' : 'info',
    userId: req.user._id,
    targetUserIds: recipientIds.map((id) => String(id)),
  });

  const tgResult = await tg.notifyAnnouncementRecipientsTelegram({
    announcement: populated,
    recipientUserIds: recipientIds.map((id) => String(id)),
    actorName: req.user.name || 'Colleague',
    actionType: 'forward',
    note: notePreview,
  });

  try {
    logActivity(req, {
      action: 'FORWARD_ANNOUNCEMENT',
      module: 'Information Portal',
      description: `${req.user.name} forwarded "${doc.title}" to ${recipientNames.join(', ')}`,
      status: 'success',
    });
  } catch (_) { }

  const out = formatForUser(populated, req.user._id);
  out.telegramSent = tgResult?.sent || 0;
  out.telegramUnlinked = tgResult?.unlinked || [];
  res.json(out);
});

// ── POST /api/announcements/:id/acknowledge ───────────────────────────
const acknowledgeAnnouncement = asyncHandler(async (req, res) => {
  const doc = await Announcement.findById(req.params.id);
  if (!doc) {
    res.status(404);
    throw new Error('Announcement not found.');
  }

  const uid = String(req.user._id);
  const already = (doc.acknowledgedBy || []).some((a) => String(a.user) === uid);
  if (!already) {
    doc.acknowledgedBy.push({
      user: req.user._id,
      userName: req.user.name || 'Staff',
      userRole: req.user.role || '',
      at: new Date(),
    });
    await doc.save();
  }

  // Mark matching notification read for this user
  Notification.updateMany(
    { type: 'announcement', entityId: String(doc._id), readBy: { $ne: req.user._id } },
    { $addToSet: { readBy: req.user._id } }
  ).catch(() => { });

  res.json({ message: 'Announcement acknowledged', announcementId: doc._id, isAcknowledged: true });
});

// ── DELETE /api/announcements/:id ─────────────────────────────────────
const deleteAnnouncement = asyncHandler(async (req, res) => {
  const doc = await Announcement.findById(req.params.id);
  if (!doc) {
    res.status(404);
    throw new Error('Announcement not found.');
  }

  const adminDev = isAdminOrDev(req.user);
  const isQuestionAuthor = doc.category === 'question' && doc.postedBy && String(doc.postedBy) === String(req.user._id);
  if (!adminDev && !isQuestionAuthor) {
    res.status(403);
    throw new Error('Only System Admin, System Developer, or the question author can delete this post.');
  }

  await doc.deleteOne();
  Notification.deleteMany({ type: 'announcement', entityId: String(req.params.id) }).catch(() => { });

  res.json({ message: 'Announcement deleted.' });
});

// ── GET /api/announcements/inactive-users ─────────────────────────────
const getInactiveStaffStatus = asyncHandler(async (req, res) => {
  if (!isAdminOrDev(req.user)) {
    res.status(403);
    throw new Error('Only System Admin or System Developer can view staff activity status.');
  }
  const Setting = require('../models/Setting');
  const { detectInactiveUsers } = require('../utils/activityReminderPoster');
  const settings = await Setting.findOne().lean();
  const days = req.query.days ? Number(req.query.days) : (settings?.inactivityReminderDays || 2);
  const detection = await detectInactiveUsers(days);
  res.json({
    ...detection,
    enabled: settings?.inactivityReminderEnabled !== false,
    lastReminderDate: settings?.lastInactivityReminderDate || '',
  });
});

// ── POST /api/announcements/activity-reminder ─────────────────────────
const postActivityReminderNow = asyncHandler(async (req, res) => {
  if (!isAdminOrDev(req.user)) {
    res.status(403);
    throw new Error('Only System Admin or System Developer can post activity reminders.');
  }
  const { checkAndPostInactivityReminder } = require('../utils/activityReminderPoster');
  const { days, customMessage } = req.body || {};
  const result = await checkAndPostInactivityReminder({
    force: true,
    thresholdDays: days ? Number(days) : undefined,
    customMessage: customMessage || '',
    triggeredBy: req.user,
  });

  if (result.skipped) {
    return res.json({
      posted: false,
      reason: result.reason,
      message: result.reason === 'all_staff_active'
        ? 'All active staff have logged in recently — no inactive users found.'
        : 'Skipped.',
    });
  }

  res.status(201).json({
    posted: true,
    announcement: formatForUser(result.announcement, req.user._id),
    telegramSent: result.telegramSent || 0,
    flaggedCount: result.detection?.allFlagged?.length || 0,
  });
});

// ── PUT /api/announcements/activity-reminder/settings ─────────────────
const updateActivityReminderSettings = asyncHandler(async (req, res) => {
  if (!isAdminOrDev(req.user)) {
    res.status(403);
    throw new Error('Only System Admin or System Developer can update activity reminder settings.');
  }
  const Setting = require('../models/Setting');
  let settings = await Setting.findOne();
  if (!settings) settings = await Setting.create({});

  if (req.body.enabled !== undefined) {
    settings.inactivityReminderEnabled = Boolean(req.body.enabled);
  }
  if (req.body.days !== undefined) {
    settings.inactivityReminderDays = Math.max(1, Math.min(30, Number(req.body.days) || 2));
  }
  await settings.save();
  res.json({
    enabled: settings.inactivityReminderEnabled !== false,
    days: settings.inactivityReminderDays || 2,
    lastReminderDate: settings.lastInactivityReminderDate || '',
  });
});

// ── POST /api/announcements/weekly-digest ─────────────────────────────
const postWeeklyDigestNow = asyncHandler(async (req, res) => {
  if (!isAdminOrDev(req.user)) {
    res.status(403);
    throw new Error('Only System Admin or System Developer can post weekly digest.');
  }
  const { checkAndPostWeeklyDigest } = require('../utils/weeklyDigestPoster');
  const result = await checkAndPostWeeklyDigest({ force: true, triggeredBy: req.user });
  res.status(201).json({
    posted: !result.skipped,
    announcement: result.announcement ? formatForUser(result.announcement, req.user._id) : null,
    stats: result.stats || null,
  });
});

module.exports = {
  getStaffOptions,
  getChatStaffDirectory,
  getPortalAnnouncements,
  getPendingEnforcement,
  createAnnouncement,
  updateAnnouncement,
  addAnnouncementReply,
  deleteAnnouncementReply,
  toggleAnnouncementReaction,
  forwardAnnouncement,
  acknowledgeAnnouncement,
  deleteAnnouncement,
  getInactiveStaffStatus,
  postActivityReminderNow,
  updateActivityReminderSettings,
  postWeeklyDigestNow,
};
