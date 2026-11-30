const Announcement = require('../models/Announcement');
const Setting = require('../models/Setting');
const User = require('../models/User');
const tg = require('./telegramNotifier');

function getAddisTodayStr() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Detect active staff (excluding 'dev') who have never logged in or
 * have not used/opened the system for at least `thresholdDays` days.
 */
async function detectInactiveUsers(thresholdDays = 2) {
  const days = Math.max(1, Math.min(30, Number(thresholdDays) || 2));
  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;

  const staff = await User.find({
    isActive: { $ne: false },
    role: { $ne: 'dev' },
  })
    .select('_id name email role department assignedStation lastLoginAt lastActiveAt isOnline telegramChatId createdAt')
    .sort({ name: 1 })
    .lean();

  const neverLoggedIn = [];
  const inactive = [];
  let activeCount = 0;

  for (const u of staff) {
    const lastSeen = u.lastActiveAt || u.lastLoginAt || null;
    const isNever = !u.lastLoginAt && !u.lastActiveAt;

    if (isNever) {
      neverLoggedIn.push({
        _id: u._id,
        name: u.name,
        role: u.role,
        department: u.department || '',
        neverLoggedIn: true,
        daysInactive: null,
        lastSeenAt: null,
        hasTelegram: Boolean(u.telegramChatId),
      });
    } else {
      const lastMs = new Date(lastSeen).getTime();
      if (lastMs < cutoffMs) {
        const diffDays = Math.max(1, Math.floor((Date.now() - lastMs) / (24 * 60 * 60 * 1000)));
        inactive.push({
          _id: u._id,
          name: u.name,
          role: u.role,
          department: u.department || '',
          neverLoggedIn: false,
          daysInactive: diffDays,
          lastSeenAt: lastSeen,
          hasTelegram: Boolean(u.telegramChatId),
        });
      } else {
        activeCount += 1;
      }
    }
  }

  return {
    thresholdDays: days,
    totalStaff: staff.length,
    activeCount,
    neverLoggedIn,
    inactive,
    allFlagged: [...neverLoggedIn, ...inactive],
  };
}

function buildReminderContent({ neverLoggedIn, inactive, thresholdDays, customMessage = '' }) {
  const lines = [
    '👋 Dear Team,',
    '',
    'Our system activity monitor noticed the following team members have not logged in or used the Baba Roti System recently:',
    '',
  ];

  if (neverLoggedIn.length > 0) {
    lines.push('🔒 Never Logged In Yet:');
    for (const u of neverLoggedIn) {
      lines.push(`• @${u.name}${u.role ? ` (${u.role})` : ''}`);
    }
    lines.push('');
  }

  if (inactive.length > 0) {
    lines.push(`⏳ Not Opened / Used Recently (${thresholdDays}+ days):`);
    for (const u of inactive) {
      lines.push(`• @${u.name}${u.role ? ` (${u.role})` : ''} — ${u.daysInactive} day${u.daysInactive === 1 ? '' : 's'} ago`);
    }
    lines.push('');
  }

  if (customMessage && String(customMessage).trim()) {
    lines.push(String(customMessage).trim());
    lines.push('');
  } else {
    lines.push('✨ Please log in and use the Baba Roti System daily to:');
    lines.push('• Record stock, production, sales, and daily tasks accurately');
    lines.push('• Read & acknowledge team updates on the Information Portal');
    lines.push('• Keep your account active and connected with the team');
    lines.push('');
    lines.push('💡 Need help logging in or forgot your password? Please contact System Admin or System Developer anytime!');
  }

  return {
    title: '📱 System Activity & Login Reminder — Please Use the Baba Roti System',
    message: lines.join('\n').trim(),
  };
}

/**
 * Check staff login/activity and automatically post an attractive reminder
 * announcement to the Information Portal (max once per day unless force=true).
 */
async function checkAndPostInactivityReminder({
  force = false,
  thresholdDays,
  customMessage = '',
  triggeredBy = null,
} = {}) {
  let settings = await Setting.findOne();
  if (!settings) {
    settings = await Setting.create({});
  }

  if (!force && settings.inactivityReminderEnabled === false) {
    return { skipped: true, reason: 'disabled' };
  }

  const todayStr = getAddisTodayStr();
  if (!force && settings.lastInactivityReminderDate === todayStr) {
    return { skipped: true, reason: 'already_posted_today' };
  }

  if (!force) {
    const existingToday = await Announcement.findOne({
      category: 'activity_reminder',
      activeDate: todayStr,
      isActive: true,
    })
      .select('_id')
      .lean();
    if (existingToday) {
      settings.lastInactivityReminderDate = todayStr;
      await settings.save().catch(() => {});
      return { skipped: true, reason: 'already_posted_today' };
    }
  }

  const effectiveDays = thresholdDays || settings.inactivityReminderDays || 2;
  const detection = await detectInactiveUsers(effectiveDays);

  if (detection.allFlagged.length === 0) {
    return {
      skipped: true,
      reason: 'all_staff_active',
      totalStaff: detection.totalStaff,
      activeCount: detection.activeCount,
    };
  }

  let poster = triggeredBy;
  if (!poster) {
    poster = await User.findOne({ role: { $in: ['admin', 'dev'] }, isActive: { $ne: false } })
      .select('_id name role')
      .sort({ role: 1 })
      .lean();
  }

  const { title, message } = buildReminderContent({
    neverLoggedIn: detection.neverLoggedIn,
    inactive: detection.inactive,
    thresholdDays: detection.thresholdDays,
    customMessage,
  });

  const mentionIds = detection.allFlagged.map((u) => u._id);
  const snapshot = detection.allFlagged.map((u) => ({
    user: u._id,
    name: u.name,
    role: u.role || '',
    neverLoggedIn: Boolean(u.neverLoggedIn),
    daysInactive: u.daysInactive || 0,
    lastSeenAt: u.lastSeenAt || null,
  }));

  const created = await Announcement.create({
    title,
    message,
    priority: 'medium',
    category: 'activity_reminder',
    inactiveSnapshot: snapshot,
    audienceType: 'all',
    targetUsers: [],
    mentions: mentionIds,
    requireAcknowledge: true,
    showOnLogin: true,
    pinned: false,
    isActive: true,
    activeDate: todayStr,
    postedBy: poster?._id || null,
    postedByName: triggeredBy?.name || 'Baba Roti Activity Monitor',
    postedByRole: triggeredBy?.role || 'system',
  });

  settings.lastInactivityReminderDate = todayStr;
  await settings.save().catch(() => {});

  const populated = await Announcement.findById(created._id)
    .populate('postedBy', 'name role avatar')
    .populate('targetUsers', 'name role department')
    .populate('mentions', 'name role department')
    .lean();

  let telegramResult = { sent: 0 };
  try {
    telegramResult = await tg.notifyAnnouncementRecipientsTelegram({
      announcement: populated,
      recipientIds: mentionIds,
      mode: 'announcement',
      actorName: populated.postedByName,
    });
  } catch (err) {
    console.warn('[ACTIVITY-REMINDER] Telegram notify warning:', err.message);
  }

  console.log(
    `[ACTIVITY-REMINDER] Auto-posted portal reminder for ${detection.allFlagged.length} staff (${detection.neverLoggedIn.length} never logged in, ${detection.inactive.length} inactive ${detection.thresholdDays}+ days).`
  );

  return {
    skipped: false,
    announcement: populated,
    detection,
    telegramSent: telegramResult?.sent || 0,
  };
}

module.exports = {
  detectInactiveUsers,
  checkAndPostInactivityReminder,
  getAddisTodayStr,
};
