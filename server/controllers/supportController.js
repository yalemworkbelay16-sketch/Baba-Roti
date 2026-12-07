const asyncHandler = require('express-async-handler');
const SupportTicket = require('../models/SupportTicket');
const Notification = require('../models/Notification');
const User = require('../models/User');
const tg = require('../utils/telegramNotifier');

// ── POST /api/support (Public — from Login page) ──────────────────────
const createSupportTicket = asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const question = String(req.body.question || '').trim();

  if (!name) {
    res.status(400);
    throw new Error('Please enter your full name.');
  }
  if (!phone) {
    res.status(400);
    throw new Error('Please enter your phone number.');
  }
  if (!question) {
    res.status(400);
    throw new Error('Please enter your question or issue.');
  }

  const ticket = await SupportTicket.create({
    name,
    phone,
    email,
    question,
    status: 'open',
  });

  // Notify Admin & Dev inside the system
  try {
    const admins = await User.find({
      role: { $in: ['admin', 'dev'] },
      isActive: { $ne: false },
    })
      .select('_id telegramChatId')
      .lean();

    if (admins.length > 0) {
      await Notification.insertMany(
        admins.map((a) => ({
          user: a._id,
          type: 'system',
          title: `🎧 New Contact Support Request from ${name}`,
          message: `${question.slice(0, 140)} (Phone: ${phone})`,
          link: '/settings?tab=support',
          isRead: false,
        }))
      ).catch(() => {});
    }

    if (typeof tg.sendTelegram === 'function') {
      const msg =
        `🎧 <b>NEW CONTACT SUPPORT REQUEST</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `👤 <b>Name:</b> ${name}\n` +
        `📱 <b>Phone:</b> ${phone}\n` +
        (email ? `📧 <b>Email:</b> ${email}\n` : '') +
        `💬 <b>Question:</b>\n${question}\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `⚡ <i>Open Settings → Contact Support to respond.</i>`;
      tg.sendTelegram(msg, { processKey: 'authLogins' });
    }
  } catch (_) {}

  res.status(201).json({
    ok: true,
    message: 'Your question has been submitted! Our support team will contact you soon.',
    ticket,
  });
});

// ── GET /api/support (Admin & Dev only) ───────────────────────────────
const getSupportTickets = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({})
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  const openCount = tickets.filter((t) => t.status === 'open').length;
  res.json({ tickets, openCount });
});

// ── PUT /api/support/:id (Admin & Dev only) ───────────────────────────
const updateSupportTicket = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    res.status(404);
    throw new Error('Support ticket not found.');
  }

  const { status, adminReply } = req.body;
  if (['open', 'in_progress', 'resolved'].includes(status)) {
    ticket.status = status;
    if (status === 'resolved') {
      ticket.resolvedAt = new Date();
      ticket.resolvedBy = req.user?._id || null;
      ticket.resolvedByName = req.user?.name || 'Admin';
    } else if (status === 'open') {
      ticket.resolvedAt = null;
      ticket.resolvedBy = null;
      ticket.resolvedByName = '';
    }
  }
  if (adminReply !== undefined) {
    ticket.adminReply = String(adminReply).trim().slice(0, 1500);
  }

  await ticket.save();
  res.json(ticket);
});

// ── DELETE /api/support/:id (Admin & Dev only) ────────────────────────
const deleteSupportTicket = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    res.status(404);
    throw new Error('Support ticket not found.');
  }
  await ticket.deleteOne();
  res.json({ ok: true, message: 'Support ticket deleted.' });
});

module.exports = {
  createSupportTicket,
  getSupportTickets,
  updateSupportTicket,
  deleteSupportTicket,
};
