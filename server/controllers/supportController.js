const asyncHandler = require('express-async-handler');
const SupportTicket = require('../models/SupportTicket');
const Notification = require('../models/Notification');
const User = require('../models/User');
const tg = require('../utils/telegramNotifier');

function normalizePhoneDigits(str) {
  return String(str || '').replace(/\D/g, '');
}

function contactMatchesTicket(ticket, contact) {
  const raw = String(contact || '').trim();
  if (!raw) return false;
  if (raw.includes('@')) {
    return Boolean(ticket.email && ticket.email.toLowerCase() === raw.toLowerCase());
  }
  const inputDigits = normalizePhoneDigits(raw);
  const ticketDigits = normalizePhoneDigits(ticket.phone);
  if (!inputDigits || !ticketDigits) return false;
  const inputTail = inputDigits.length >= 9 ? inputDigits.slice(-9) : inputDigits;
  const ticketTail = ticketDigits.length >= 9 ? ticketDigits.slice(-9) : ticketDigits;
  return ticketDigits === inputDigits || ticketTail === inputTail;
}

function withBackfilledMessages(ticketObj) {
  const t = ticketObj && typeof ticketObj.toObject === 'function' ? ticketObj.toObject() : { ...ticketObj };
  if (!Array.isArray(t.messages) || t.messages.length === 0) {
    const msgs = [];
    if (t.question) {
      msgs.push({
        sender: 'user',
        senderName: t.name || 'User',
        text: t.question,
        createdAt: t.createdAt || new Date(),
      });
    }
    if (t.adminReply) {
      msgs.push({
        sender: 'admin',
        senderName: t.resolvedByName || 'Support Team',
        text: t.adminReply,
        createdAt: t.resolvedAt || t.updatedAt || new Date(),
      });
    }
    t.messages = msgs;
  }
  return t;
}

async function notifyAdminsSupport(title, message, tgText) {
  try {
    const admins = await User.find({
      role: { $in: ['admin', 'dev'] },
      isActive: { $ne: false },
    })
      .select('_id')
      .lean();

    if (admins.length > 0) {
      await Notification.insertMany(
        admins.map((a) => ({
          user: a._id,
          type: 'system',
          title,
          message: String(message || '').slice(0, 180),
          link: '/settings?tab=support',
          isRead: false,
        }))
      ).catch(() => {});
    }

    if (typeof tg.sendTelegram === 'function' && tgText) {
      tg.sendTelegram(tgText, { processKey: 'authLogins' });
    }
  } catch (_) {}
}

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
    messages: [
      {
        sender: 'user',
        senderName: name,
        text: question,
        createdAt: new Date(),
      },
    ],
  });

  const tgMsg =
    `🎧 <b>NEW CONTACT SUPPORT REQUEST</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 <b>Name:</b> ${name}\n` +
    `📱 <b>Phone:</b> ${phone}\n` +
    (email ? `📧 <b>Email:</b> ${email}\n` : '') +
    `💬 <b>Question:</b>\n${question}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `⚡ <i>Open Settings → Contact Support to reply.</i>`;

  await notifyAdminsSupport(
    `🎧 New Contact Support Request from ${name}`,
    `${question.slice(0, 140)} (Phone: ${phone})`,
    tgMsg
  );

  res.status(201).json({
    ok: true,
    message: 'Your question has been submitted! Our support team will reply here soon.',
    ticket: withBackfilledMessages(ticket),
  });
});

// ── GET /api/support/lookup?contact=... (Public — sender checks replies) ─
const lookupSupportTickets = asyncHandler(async (req, res) => {
  const contact = String(req.query.contact || '').trim();
  if (!contact) {
    res.status(400);
    throw new Error('Please enter your phone number or email address.');
  }

  let query = {};
  if (contact.includes('@')) {
    query = { email: contact.toLowerCase() };
  } else {
    const digits = normalizePhoneDigits(contact);
    if (digits.length < 6) {
      res.status(400);
      throw new Error('Please enter a valid phone number or email address.');
    }
    const tail = digits.slice(-9);
    query = { phone: { $regex: tail.split('').join('\\D*') + '$' } };
  }

  const rows = await SupportTicket.find(query)
    .sort({ updatedAt: -1 })
    .limit(10)
    .lean();

  const tickets = rows.map(withBackfilledMessages);
  res.json({ tickets });
});

// ── POST /api/support/:id/reply (Public — sender follow-up message) ───
const userReplySupportTicket = asyncHandler(async (req, res) => {
  const contact = String(req.body.contact || '').trim();
  const text = String(req.body.text || '').trim().slice(0, 1500);

  if (!text) {
    res.status(400);
    throw new Error('Please type a message.');
  }

  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    res.status(404);
    throw new Error('Support conversation not found.');
  }

  if (!contactMatchesTicket(ticket, contact)) {
    res.status(403);
    throw new Error('Phone or email does not match this support conversation.');
  }

  if (!Array.isArray(ticket.messages) || ticket.messages.length === 0) {
    ticket.messages = withBackfilledMessages(ticket).messages;
  }

  ticket.messages.push({
    sender: 'user',
    senderName: ticket.name,
    text,
    createdAt: new Date(),
  });

  if (ticket.status === 'resolved') {
    ticket.status = 'open';
    ticket.resolvedAt = null;
    ticket.resolvedBy = null;
    ticket.resolvedByName = '';
  }

  await ticket.save();

  const tgMsg =
    `💬 <b>SUPPORT CHAT FOLLOW-UP</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 <b>From:</b> ${ticket.name} (${ticket.phone})\n` +
    `💬 <b>Message:</b>\n${text}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `⚡ <i>Open Settings → Contact Support to reply.</i>`;

  await notifyAdminsSupport(
    `💬 Support follow-up from ${ticket.name}`,
    text.slice(0, 140),
    tgMsg
  );

  res.json({ ticket: withBackfilledMessages(ticket) });
});

// ── GET /api/support (Admin & Dev only) ───────────────────────────────
const getSupportTickets = asyncHandler(async (req, res) => {
  const rows = await SupportTicket.find({})
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();
  const tickets = rows.map(withBackfilledMessages);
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

  if (!Array.isArray(ticket.messages) || ticket.messages.length === 0) {
    ticket.messages = withBackfilledMessages(ticket).messages;
  }

  const { status, adminReply, replyText } = req.body;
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

  const incomingText =
    replyText !== undefined
      ? String(replyText).trim().slice(0, 1500)
      : adminReply !== undefined
      ? String(adminReply).trim().slice(0, 1500)
      : '';

  let sentNewReply = false;
  if (incomingText && (replyText !== undefined || incomingText !== ticket.adminReply)) {
    ticket.adminReply = incomingText;
    ticket.messages.push({
      sender: 'admin',
      senderName: req.user?.name || 'Support Team',
      text: incomingText,
      createdAt: new Date(),
    });
    sentNewReply = true;
  }

  await ticket.save();

  // If the sender's phone matches a registered Telegram user, notify them on Telegram too
  if (sentNewReply && typeof tg.sendToOne === 'function') {
    try {
      const digits = normalizePhoneDigits(ticket.phone);
      const tail = digits.length >= 9 ? digits.slice(-9) : digits;
      if (tail) {
        const matchedUser = await User.findOne({
          phone: { $regex: tail + '$' },
          telegramChatId: { $exists: true, $ne: '' },
        })
          .select('telegramChatId')
          .lean();
        if (matchedUser?.telegramChatId) {
          tg.sendToOne(
            matchedUser.telegramChatId,
            `🎧 <b>Reply from Baba Roti Support</b> (${req.user?.name || 'Support Team'}):\n\n${incomingText}`
          );
        }
      }
    } catch (_) {}
  }

  res.json({ ticket: withBackfilledMessages(ticket) });
});

// ── DELETE /api/support/:id (Admin & Dev only) ────────────────────────
const deleteSupportTicket = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    res.status(404);
    throw new Error('Support ticket not found.');
  }
  await ticket.deleteOne();
  res.json({ ok: true });
});

module.exports = {
  createSupportTicket,
  lookupSupportTickets,
  userReplySupportTicket,
  getSupportTickets,
  updateSupportTicket,
  deleteSupportTicket,
};
