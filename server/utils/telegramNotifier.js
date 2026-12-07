/**
 * Baba Roti  Café— Telegram Notification Service
 * ─────────────────────────────────────────────────────────────────
 * Sends richly-formatted HTML messages to a Telegram bot/channel
 * whenever a meaningful CRUD event occurs in the system.
 *
 * Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in your .env file.
 * If either is missing the module silently no-ops (safe for dev).
 */

const https = require('https');
const Setting = require('../models/Setting');

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '8849417539:AAFXg2njcRGhnq8EPTtHusuEVuur5qqVzAk';
// Default verified hotel admin & management Telegram chat IDs
const DEFAULT_FALLBACK_CHAT_IDS = ['7951472080'];
// Fallback: env-var chat IDs (used if DB has no subscribers yet)
const ENV_CHAT_IDS = (process.env.TELEGRAM_CHAT_ID || '7951472080')
  .split(',')
  .map(id => id.trim())
  .filter(id => id && id !== 'your_chat_id_here' && id !== 'null' && id !== 'undefined' && id !== '1286578760');
const HOTEL = 'Baba Roti';

// In-memory blacklist for chats that blocked the bot or are invalid, preventing socket leaks & log spam
const permanentlySuppressedChats = new Set(['1286578760']);

function cleanChatId(id) {
  if (!id) return null;
  const s = String(id).trim();
  if (!s || s === 'null' || s === 'undefined' || s === 'your_chat_id_here') return null;
  return s;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ── Low-level sender ─────────────────────────────────────────────
async function getChatIds(options = {}) {
  try {
    const { processKey, waiterUserId, waiterChatId, adminAndDevOnly = false } = options;
    const User = require('../models/User');
    const [settings, inactiveUsers, activeStaff] = await Promise.all([
      Setting.findOne().select('telegramSubscribers telegramNotificationSettings').lean(),
      User.find({ isActive: false }).select('telegramChatId phone email name').lean(),
      User.find({ isActive: { $ne: false }, telegramChatId: { $exists: true, $ne: '' } }).select('telegramChatId role name _id email phone').lean(),
    ]);

    const notifSettings = settings?.telegramNotificationSettings || {};

    // 1. If this specific process is explicitly disallowed (false), return empty list immediately
    if (processKey && notifSettings[processKey] === false) {
      return [];
    }

    // Build blocklists from disabled/deactivated accounts
    const blockedChatIds = new Set(
      (inactiveUsers || [])
        .map(u => cleanChatId(u.telegramChatId))
        .filter(Boolean)
    );
    const blockedPhones = new Set(
      (inactiveUsers || [])
        .map(u => (u.phone || '').replace(/\D/g, '').slice(-9))
        .filter(Boolean)
    );
    const blockedEmails = new Set(
      (inactiveUsers || [])
        .map(u => (u.email || '').toLowerCase().trim())
        .filter(Boolean)
    );

    // Strictly restrict to Admin & System Developer accounts + system owner fallback chats
    if (adminAndDevOnly) {
      const adminDevIds = new Set();
      for (const staff of (activeStaff || [])) {
        if (!['admin', 'dev'].includes(staff.role)) continue;
        const cId = cleanChatId(staff.telegramChatId);
        if (cId && !blockedChatIds.has(cId) && !permanentlySuppressedChats.has(cId)) {
          adminDevIds.add(cId);
        }
      }
      for (const fallbackId of [...ENV_CHAT_IDS, ...DEFAULT_FALLBACK_CHAT_IDS]) {
        const cId = cleanChatId(fallbackId);
        if (cId && !blockedChatIds.has(cId) && !permanentlySuppressedChats.has(cId)) {
          adminDevIds.add(cId);
        }
      }
      return Array.from(adminDevIds);
    }

    const validSubscribers = (settings?.telegramSubscribers || []).filter(s => {
      const cId = cleanChatId(s.chatId);
      const sPhone = (s.phone || '').replace(/\D/g, '').slice(-9);
      const sUser = (s.username || '').toLowerCase().trim();
      const sName = (s.name || '').toLowerCase().trim();

      if (cId && blockedChatIds.has(cId)) return false;
      if (sPhone && blockedPhones.has(sPhone)) return false;
      if (sUser && blockedEmails.has(sUser)) return false;
      if (sName && blockedEmails.has(sName)) return false;
      return true;
    });

    const MANAGEMENT_ROLES = new Set(['admin', 'manager', 'operation_manager', 'finance', 'supervisor', 'dev']);
    const isFinancialProcess = ['salesImport', 'dailyReports', 'expenses'].includes(processKey);
    const isOrderProcess = ['posOrders', 'customerQrOrders', 'captainOrders'].includes(processKey);

    const restrictFinancial = notifSettings.restrictFinancialToManagement !== false;
    const staffOwnOrdersOnly = notifSettings.staffSeeOwnOrdersOnly !== false;

    // Default allowed operational roles per process (Registered Roles: admin, manager, operation_manager, executive_chef, finance, supervisor, storekeeper, cashier, waiter, fb_team, dev)
    const DEFAULT_PROCESS_ROLES = {
      salesImport: ['admin', 'manager', 'operation_manager', 'finance', 'dev'],
      posOrders: ['admin', 'manager', 'operation_manager', 'cashier', 'dev'],
      customerQrOrders: ['admin', 'manager', 'operation_manager', 'executive_chef', 'supervisor', 'waiter', 'fb_team', 'dev'],
      captainOrders: ['admin', 'manager', 'operation_manager', 'executive_chef', 'supervisor', 'cashier', 'waiter', 'fb_team', 'dev'],
      stockTransactions: ['admin', 'manager', 'operation_manager', 'executive_chef', 'finance', 'supervisor', 'storekeeper', 'fb_team', 'dev'],
      stockRequests: ['admin', 'manager', 'operation_manager', 'executive_chef', 'supervisor', 'storekeeper', 'fb_team', 'dev'],
      consumption: ['admin', 'manager', 'operation_manager', 'executive_chef', 'supervisor', 'cashier', 'waiter', 'fb_team', 'storekeeper', 'dev'],
      expenses: ['admin', 'manager', 'operation_manager', 'finance', 'supervisor', 'dev'],
      dailyReports: ['admin', 'manager', 'operation_manager', 'finance', 'supervisor', 'dev'],
      authLogins: ['admin', 'dev'],
      masterData: ['admin', 'manager', 'operation_manager', 'executive_chef', 'finance', 'dev'],
    };

    // Staff lookup by chatId
    const staffByChatId = new Map();
    (activeStaff || []).forEach(u => {
      const c = cleanChatId(u.telegramChatId);
      if (c) staffByChatId.set(c, u);
    });

    const isManagementChat = (cId, sub) => {
      if (DEFAULT_FALLBACK_CHAT_IDS.includes(String(cId)) || ENV_CHAT_IDS.includes(String(cId))) {
        return true;
      }
      const staffUser = staffByChatId.get(String(cId));
      if (staffUser && MANAGEMENT_ROLES.has(staffUser.role)) {
        return true;
      }
      if (sub) {
        const sPhone = (sub.phone || '').replace(/\D/g, '').slice(-9);
        const sUser = (sub.username || '').toLowerCase().trim();
        const matched = (activeStaff || []).find(u => {
          const uPhone = (u.phone || '').replace(/\D/g, '').slice(-9);
          const uEmail = (u.email || '').toLowerCase().trim();
          return (sPhone && uPhone === sPhone) || (sUser && uEmail === sUser);
        });
        if (matched && MANAGEMENT_ROLES.has(matched.role)) {
          return true;
        }
      }
      return false;
    };

    // Helper: checks if a specific user/role is authorized for this process
    const isUserAllowedForProcess = (role, customAlerts) => {
      if (!processKey) return true;
      // System Developer role has ALL access by default across every operational process
      if (role === 'dev') return true;
      if (MANAGEMENT_ROLES.has(role)) return true;

      // 1. If user has explicit individual alert preferences configured
      if (Array.isArray(customAlerts) && customAlerts.length > 0) {
        if (processKey === 'consumption') return customAlerts.includes('consumption');
        if (isOrderProcess) return customAlerts.includes('ownOrders') || customAlerts.includes('allOrders');
        if (['stockTransactions', 'stockRequests'].includes(processKey)) return customAlerts.includes('stockAlerts');
        if (isFinancialProcess) return customAlerts.includes('financials');
        return customAlerts.includes('allOrders');
      }

      // 2. Fallback to Role-Based settings configured in Process Controls
      const allowedRoles = (notifSettings.processRoles && notifSettings.processRoles[processKey]) ||
        DEFAULT_PROCESS_ROLES[processKey] ||
        ['admin', 'manager', 'dev'];

      return allowedRoles.includes(role);
    };

    const targetChatIds = new Set();

    // 1. Process valid subscribers
    for (const sub of validSubscribers) {
      const cId = cleanChatId(sub.chatId);
      if (!cId || permanentlySuppressedChats.has(cId)) continue;

      const isMgmt = isManagementChat(cId, sub);
      const staffUser = staffByChatId.get(cId);
      const subRole = staffUser?.role || sub.role || 'waiter';
      const customAlerts = staffUser?.telegramAlerts || sub.allowedAlerts;

      // Role & Individual Process Filtering
      if (!isMgmt && !isUserAllowedForProcess(subRole, customAlerts)) {
        continue;
      }

      // Financial security: If financial process and restricted to management, skip non-management
      if (isFinancialProcess && restrictFinancial && !isMgmt) {
        continue;
      }

      // Order privacy: If order process and staff should only see own orders
      if (isOrderProcess && staffOwnOrdersOnly && !isMgmt) {
        const matchesWaiter = (waiterChatId && String(waiterChatId) === cId) ||
          (waiterUserId && staffUser && String(staffUser._id) === String(waiterUserId)) ||
          (customAlerts && customAlerts.includes('allOrders'));
        if (!matchesWaiter) {
          continue; // Waiter only sees their own orders
        }
      }

      targetChatIds.add(cId);
    }

    // 2. Active staff accounts with telegramChatId
    for (const staff of (activeStaff || [])) {
      const cId = cleanChatId(staff.telegramChatId);
      if (!cId || blockedChatIds.has(cId) || permanentlySuppressedChats.has(cId)) continue;

      const isMgmt = MANAGEMENT_ROLES.has(staff.role);
      const customAlerts = staff.telegramAlerts;

      // Role & Individual Process Filtering
      if (!isMgmt && !isUserAllowedForProcess(staff.role, customAlerts)) {
        continue;
      }

      if (isFinancialProcess && restrictFinancial && !isMgmt) {
        continue;
      }

      if (isOrderProcess && staffOwnOrdersOnly && !isMgmt) {
        const matchesWaiter = (waiterChatId && String(waiterChatId) === cId) ||
          (waiterUserId && String(staff._id) === String(waiterUserId)) ||
          (customAlerts && customAlerts.includes('allOrders'));
        if (!matchesWaiter) {
          continue;
        }
      }

      targetChatIds.add(cId);
    }

    // 3. Fallbacks and Env chat IDs (these represent executive admin / system owners)
    for (const fallbackId of [...ENV_CHAT_IDS, ...DEFAULT_FALLBACK_CHAT_IDS]) {
      const cId = cleanChatId(fallbackId);
      if (cId && !blockedChatIds.has(cId) && !permanentlySuppressedChats.has(cId)) {
        targetChatIds.add(cId);
      }
    }

    return Array.from(targetChatIds);
  } catch (err) {
    console.warn('[Telegram] Chat IDs fetch error:', err.message);
    return [...new Set([...ENV_CHAT_IDS, ...DEFAULT_FALLBACK_CHAT_IDS])].filter(
      id => id && id !== 'null' && id !== 'undefined' && !permanentlySuppressedChats.has(String(id))
    );
  }
}

function sendToOne(chatId, text) {
  return new Promise((resolve) => {
    const cleanId = cleanChatId(chatId);
    if (!cleanId || permanentlySuppressedChats.has(cleanId)) {
      return resolve({ ok: false, error: 'Suppressed chat ID' });
    }

    const body = JSON.stringify({
      chat_id: cleanId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    });

    const options = {
      hostname: 'api.telegram.org',
      path: `/bot${BOT_TOKEN}/sendMessage`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      timeout: 7000,
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200) {
          resolve({ ok: true, data });
        } else {
          if (data.includes('bot was blocked by the user') || data.includes('chat not found') || data.includes('user is deactivated')) {
            permanentlySuppressedChats.add(cleanId);
            console.log(`[Telegram] Chat ${cleanId} blocked the bot or is invalid. Suppressed future notifications.`);
          } else {
            console.warn(`[Telegram] Non-200 for chat ${cleanId}:`, data);
          }
          resolve({ ok: false, error: data });
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      console.warn(`[Telegram] Request timed out for chat ${cleanId}`);
      resolve({ ok: false, error: 'Timeout' });
    });

    req.on('error', (err) => {
      console.warn(`[Telegram] Send error to ${cleanId}:`, err.message);
      resolve({ ok: false, error: err.message });
    });

    req.write(body);
    req.end();
  });
}

function sendTelegram(text, options = {}) {
  if (!BOT_TOKEN || BOT_TOKEN === 'your_bot_token_here') return;
  // Fire-and-forget async
  getChatIds(options).then(ids => {
    if (!ids || !ids.length) return;
    ids.forEach(id => sendToOne(id, text));
  }).catch((err) => {
    console.warn('[Telegram] Dispatch error:', err.message);
  });
}

// ── Timestamp helper ─────────────────────────────────────────────
function now() {
  return new Date().toLocaleString('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ── ETB formatter ────────────────────────────────────────────────
function etb(n) {
  return `ETB ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ═══════════════════════════════════════════════════════════════
//  PUBLIC NOTIFICATION FUNCTIONS
// ═══════════════════════════════════════════════════════════════

// ── AUTH ────────────────────────────────────────────────────────

/** User logged in */
function notifyLogin(user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🔐 <b>USER LOGIN</b>

👤 <b>Name:</b>  ${user.name}
📧 <b>Email:</b> ${user.email}
🎭 <b>Role:</b>  ${user.role.toUpperCase()}
🕐 <b>Time:</b>  ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'authLogins' }
  );
}

/** New staff account created */
function notifyUserCreated(newUser, createdBy) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
👥 <b>NEW STAFF ACCOUNT</b>

👤 <b>Name:</b>       ${newUser.name}
📧 <b>Email:</b>      ${newUser.email}
🎭 <b>Role:</b>       ${newUser.role.toUpperCase()}
🛠 <b>Created by:</b> ${createdBy || 'System'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

/** Staff account status changed (enabled / disabled) */
function notifyUserStatusChanged(user, status, actor) {
  const isEnabled = status === 'enabled';
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
${isEnabled ? '✅' : '🔒'} <b>STAFF ACCOUNT ${isEnabled ? 'ENABLED' : 'DISABLED'}</b>

👤 <b>Staff:</b>      ${user.name}
📧 <b>Email:</b>      ${user.email}
🎭 <b>Role:</b>       ${(user.role || '').toUpperCase()}
⚡ <b>Status:</b>     ${isEnabled ? 'Active (Subscribed)' : 'Disabled (Notifications Stopped)'}
🛠 <b>Action by:</b>  ${actor?.name || 'Admin'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

/** Staff account deleted / removed */
function notifyUserDeleted(user, actor) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>STAFF ACCOUNT REMOVED</b>

👤 <b>Staff:</b>      ${user.name}
📧 <b>Email:</b>      ${user.email}
🎭 <b>Role:</b>       ${(user.role || '').toUpperCase()}
🔕 <b>Telegram:</b>   Subscription Removed & Notifications Stopped
🛠 <b>Removed by:</b> ${actor?.name || 'Admin'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

/** Staff role changed */
function notifyUserRoleChanged(user, oldRole, newRole, actor) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🎭 <b>STAFF ROLE CHANGED</b>

👤 <b>Staff:</b>      ${user.name}
📧 <b>Email:</b>      ${user.email}
🔄 <b>Role:</b>       ${oldRole.toUpperCase()} → <b>${newRole.toUpperCase()}</b>
🛠 <b>Changed by:</b> ${actor?.name || 'Admin'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── STOCK TRANSACTIONS ───────────────────────────────────────────

const VOUCHER_EMOJI = {
  cash_grv: '💵',
  credit_grv: '🏦',
  fresh_bazaar: '🌿',
  pos_adjustment: '📈',
  neg_adjustment: '📉',
  disposal: '🗑️',
  sales_import: '📥',
};

const VOUCHER_LABEL = {
  cash_grv: 'Cash GRV',
  credit_grv: 'Credit GRV',
  fresh_bazaar: 'Fresh Bazaar',
  pos_adjustment: 'Positive Adjustment',
  neg_adjustment: 'Negative Adjustment',
  disposal: 'Disposal',
  sales_import: 'Sales Import',
};

/** New stock transaction created */
function notifyTransaction(txn, user) {
  const emoji = VOUCHER_EMOJI[txn.voucherType] || '📦';
  const label = VOUCHER_LABEL[txn.voucherType] || txn.voucherType;
  const direction = txn.type === 'in' ? '📥 IN' : '📤 OUT';

  const items = (txn.items || []).map(i =>
    `  • ${i.material?.name || '—'} × <b>${i.quantity}</b> ${i.material?.unit || ''} @ ${etb(i.unitCost)}`
  ).join('\n');

  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
${emoji} <b>NEW ${label.toUpperCase()}</b>

🔖 <b>Voucher No:</b>  ${txn.voucherNo || 'Auto'}
↕️  <b>Direction:</b>  ${direction}
🏪 <b>Supplier:</b>   ${txn.supplier?.name || '—'}
💰 <b>Total:</b>      ${etb(txn.totalAmount)}
📋 <b>Status:</b>     ${(txn.status || 'pending').toUpperCase()}

📦 <b>Items:</b>
${items || '  —'}

👤 <b>Recorded by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

/** Transaction workflow advanced (check / approve / post / void) */
function notifyTransactionAdvanced(txn, action, by) {
  const actionEmoji = {
    check: '✅',
    approve: '🟣',
    post: '🟢',
    void: '🔴',
  };
  const emoji = actionEmoji[action] || '🔄';
  const label = VOUCHER_LABEL[txn.voucherType] || txn.voucherType;

  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
${emoji} <b>VOUCHER ${action.toUpperCase()}ED</b>

🔖 <b>Voucher:</b> ${txn.voucherNo || txn._id?.toString().slice(-6)}
📄 <b>Type:</b>    ${label}
💰 <b>Total:</b>   ${etb(txn.totalAmount)}
📋 <b>Status:</b>  ${(txn.status || '').toUpperCase()}

👤 <b>By:</b>   ${by?.name || '—'} (${by?.role || ''})
🕐 <b>Time:</b> ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

/** Transaction deleted / moved to recycle bin */
function notifyTransactionDeleted(txn, user) {
  const label = VOUCHER_LABEL[txn.voucherType] || txn.voucherType;
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>TRANSACTION DELETED</b>

🔖 <b>Voucher:</b> ${txn.voucherNo || '—'}
📄 <b>Type:</b>    ${label}
💰 <b>Total:</b>   ${etb(txn.totalAmount)}

👤 <b>Deleted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── RAW MATERIALS ────────────────────────────────────────────────

/** Raw material created */
function notifyMaterialCreated(mat, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🧱 <b>NEW RAW MATERIAL</b>

🏷 <b>Code:</b>          ${escapeHtml(mat.code || '—')}
📦 <b>Name:</b>          ${escapeHtml(mat.name)}
🗂 <b>Category:</b>      ${escapeHtml(mat.category || '—')}
⚖️  <b>Unit:</b>          ${escapeHtml(mat.unit)}
📊 <b>Opening Stock:</b> ${mat.currentStock ?? 0} ${escapeHtml(mat.unit)}
💰 <b>Unit Cost:</b>     ${etb(mat.unitCost)}

👤 <b>Added by:</b> ${escapeHtml(user?.name || '—')}
🕐 <b>Time:</b>     ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

/** Raw material updated — shows exactly what changed */
function notifyMaterialUpdated(mat, user, changes = []) {
  const diffLines = changes.length
    ? changes.map(c => `  • <b>${c.label}:</b>  <s>${c.from}</s> → <b>${c.to}</b>`).join('\n')
    : '  • (no tracked fields changed)';

  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
✏️ <b>RAW MATERIAL UPDATED</b>

🏷 <b>Code:</b> ${mat.code || '—'}
📦 <b>Name:</b> ${mat.name}

📝 <b>Changes:</b>
${diffLines}

👤 <b>Updated by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

/** Raw material deleted */
function notifyMaterialDeleted(mat, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>RAW MATERIAL DELETED</b>

📦 <b>Name:</b>     ${mat.name}
🏷 <b>Code:</b>     ${mat.code || '—'}
📊 <b>Stock was:</b> ${mat.currentStock} ${mat.unit}

👤 <b>Deleted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── SUPPLIERS ────────────────────────────────────────────────────

function notifySupplierCreated(supplier, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🚚 <b>NEW SUPPLIER</b>

🏢 <b>Name:</b>     ${supplier.name}
🗂 <b>Category:</b> ${supplier.category || 'General'}
👤 <b>Contact:</b>  ${supplier.contactPerson || '—'}
📞 <b>Phone:</b>    ${supplier.phone || '—'}

🛠 <b>Added by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>     ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifySupplierUpdated(supplier, user, changes = []) {
  if (!changes.length) return;
  const diffLines = changes.map(c => `  • <b>${c.label}:</b>  <s>${c.from}</s> → <b>${c.to}</b>`).join('\n');
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
✏️ <b>SUPPLIER UPDATED</b>

🏢 <b>Name:</b> ${supplier.name}

📝 <b>Changes:</b>
${diffLines}

👤 <b>Updated by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifySupplierDeleted(supplier, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>SUPPLIER DELETED</b>

🏢 <b>Name:</b>     ${supplier.name}
🗂 <b>Category:</b> ${supplier.category || '—'}

👤 <b>Deleted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── PRODUCTS ─────────────────────────────────────────────────────

function notifyProductCreated(product, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🍽️ <b>NEW PRODUCT</b>

🏷 <b>Code:</b>        ${escapeHtml(product.code || '—')}
📦 <b>Name:</b>        ${escapeHtml(product.name)}
🗂 <b>Category:</b>    ${escapeHtml(product.category || '—')}
🧪 <b>Ingredients:</b> ${product.ingredients?.length || 0} item(s)
💰 <b>Sell Price:</b>  ${etb(product.sellingPrice)}

👤 <b>Added by:</b> ${escapeHtml(user?.name || '—')}
🕐 <b>Time:</b>     ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyProductUpdated(product, user, changes = []) {
  if (!changes.length) return; // Only notify if something actually changed
  const diffLines = changes.map(c => `  • <b>${c.label}:</b>  <s>${c.from}</s> → <b>${c.to}</b>`).join('\n');
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
✏️ <b>PRODUCT UPDATED</b>

🏷 <b>Code:</b> ${product.code || '—'}
📦 <b>Name:</b> ${product.name}

📝 <b>Changes:</b>
${diffLines}

👤 <b>Updated by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyProductDeleted(product, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>PRODUCT DELETED</b>

📦 <b>Name:</b>     ${product.name}
🏷 <b>Code:</b>     ${product.code || '—'}

👤 <b>Deleted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── SYSTEM SETTINGS ──────────────────────────────────────────────

function notifySettingsChanged(changes, user, title = 'SYSTEM SETTINGS CHANGED') {
  let formattedLines = [];

  if (Array.isArray(changes)) {
    if (changes.length === 0) return; // Nothing actually changed — do not spam Telegram
    formattedLines = changes.map((c) => {
      if (c.from !== undefined && c.to !== undefined) {
        return `  • <b>${escapeHtml(c.label)}:</b> <code>${escapeHtml(c.from)}</code> → <code>${escapeHtml(c.to)}</code>`;
      }
      return `  • <b>${escapeHtml(c.label)}:</b> ${escapeHtml(c.summary ?? '')}`;
    });
  } else if (changes && typeof changes === 'object') {
    if (changes.action) {
      formattedLines.push(`  • <b>Action:</b> ${escapeHtml(changes.action)}`);
      if (changes.updatedCount !== undefined) {
        formattedLines.push(`  • <b>Updated Items:</b> ${escapeHtml(changes.updatedCount)}`);
      }
    } else {
      formattedLines = Object.entries(changes)
        .filter(([k]) => !['_id', '__v', 'createdAt', 'updatedAt', 'devMasterKey', 'newDevMasterKey', 'telegramSubscribers', 'passwordVerification'].includes(k))
        .map(([k, v]) => `  • <b>${escapeHtml(k)}:</b> ${escapeHtml(typeof v === 'object' ? JSON.stringify(v) : v)}`);
    }
  }

  if (formattedLines.length === 0) return;

  const MAX_LINES = 25;
  const shownLines = formattedLines.slice(0, MAX_LINES);
  if (formattedLines.length > MAX_LINES) {
    shownLines.push(`  <i>…and ${formattedLines.length - MAX_LINES} more setting change(s)</i>`);
  }

  const roleText = user?.role ? ` (${String(user.role).replace(/_/g, ' ').toUpperCase()})` : '';

  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
⚙️ <b>${escapeHtml(title)}</b>

${shownLines.join('\n')}

👤 <b>Changed by:</b> ${escapeHtml(user?.name || 'System')}${escapeHtml(roleText)}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { adminAndDevOnly: true }
  );
}

// ── RECYCLE BIN ──────────────────────────────────────────────────

function notifyRestored(type, name, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
♻️ <b>ITEM RESTORED</b>

📂 <b>Type:</b> ${type}
📦 <b>Item:</b> ${name}

👤 <b>Restored by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyBinEmptied(user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>RECYCLE BIN EMPTIED</b>

All deleted items permanently removed.

👤 <b>By:</b>   ${user?.name || '—'}
🕐 <b>Time:</b> ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── INVENTORY COUNT ──────────────────────────────────────────────

function notifyInventoryCountSubmitted(count, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
📋 <b>INVENTORY COUNT SUBMITTED</b>

🏪 <b>Store:</b>  ${count.storeName || 'Main Store'}
📅 <b>Period:</b> ${count.period || '—'}
📊 <b>Items:</b>  ${count.items?.length || 0} lines counted

👤 <b>Submitted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>         ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── TRANSACTION UPDATED ──────────────────────────────────────────

function notifyTransactionUpdated(txn, user) {
  const label = VOUCHER_LABEL[txn.voucherType] || txn.voucherType;
  const emoji = VOUCHER_EMOJI[txn.voucherType] || '📦';
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
${emoji} <b>${label.toUpperCase()} EDITED</b>

🔖 <b>Voucher:</b> ${txn.voucherNo || '—'}
💰 <b>New Total:</b> ${etb(txn.totalAmount)}
📋 <b>Status:</b>   PENDING (reset)

👤 <b>Edited by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>     ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── BULK DELETE ───────────────────────────────────────────────────

function notifyBulkDeleted(type, count, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>BULK DELETE</b>

📂 <b>Type:</b>  ${type}
🔢 <b>Count:</b> ${count} item(s) moved to recycle bin

👤 <b>By:</b>   ${user?.name || '—'}
🕐 <b>Time:</b> ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── USER STATUS / ROLE CHANGES ────────────────────────────────────

function notifyUserStatusChanged(user, status, changedBy) {
  const emoji = status === 'enabled' ? '✅' : '🔴';
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
${emoji} <b>ACCOUNT ${status.toUpperCase()}</b>

👤 <b>User:</b>  ${user.name}
📧 <b>Email:</b> ${user.email}
🎭 <b>Role:</b>  ${user.role.toUpperCase()}

🛠 <b>Changed by:</b> ${changedBy?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyUserRoleChanged(user, oldRole, newRole, changedBy) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🎭 <b>USER ROLE CHANGED</b>

👤 <b>User:</b>     ${user.name}
📧 <b>Email:</b>    ${user.email}
🔄 <b>Role:</b>     <s>${oldRole.toUpperCase()}</s> → <b>${newRole.toUpperCase()}</b>

🛠 <b>Changed by:</b> ${changedBy?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyUserDeleted(user, deletedBy) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>STAFF ACCOUNT DELETED</b>

👤 <b>Name:</b>  ${user.name}
📧 <b>Email:</b> ${user.email}
🎭 <b>Role:</b>  ${user.role.toUpperCase()}

🛠 <b>Deleted by:</b> ${deletedBy?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── INVENTORY COUNT APPROVED ──────────────────────────────────────

function notifyInventoryCountApproved(count, user) {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const period = `${MONTHS[(count.periodMonth || 1) - 1]} ${count.periodYear || ''}`;
  const varLines = [
    count.positiveVariance ? `  📈 Positive: ${etb(count.positiveVariance)}` : null,
    count.negativeVariance ? `  📉 Negative: ${etb(Math.abs(count.negativeVariance))}` : null,
    `  📊 Net: ${etb(count.netVarianceValue || 0)}`,
  ].filter(Boolean).join('\n');

  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
✅ <b>INVENTORY COUNT APPROVED</b>

🏪 <b>Store:</b>  ${count.storeLocation || 'Main Store'}
📅 <b>Period:</b> ${period}
📦 <b>Items:</b>  ${count.totalItems || 0} lines

💹 <b>Variance Summary:</b>
${varLines}

👤 <b>Approved by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── PURCHASES ─────────────────────────────────────────────────────

const PURCHASE_ACTION_EMOJI = {
  draft: '📝',
  checked: '✅',
  approved: '🟣',
  received: '📦',
  cancelled: '🔴',
};

function notifyPurchaseCreated(purchase, user) {
  const items = (purchase.items || []).map(i =>
    `  • ${i.material?.name || '—'} × <b>${i.quantity}</b> ${i.material?.unit || ''} @ ${etb(i.unitCost)}`
  ).join('\n');
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
📝 <b>NEW PURCHASE ORDER (DRAFT)</b>

🔖 <b>Invoice No:</b>  ${purchase.invoiceNumber || 'Pending'}
🏪 <b>Supplier:</b>   ${purchase.supplier?.name || '—'}
💰 <b>Total:</b>      ${etb(purchase.totalAmount)}
📋 <b>Status:</b>     DRAFT

📦 <b>Items:</b>
${items || '  —'}

👤 <b>Created by:</b> ${user?.name || '—'} (${user?.role || ''})
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyPurchaseAdvanced(purchase, action, actor) {
  const emoji = PURCHASE_ACTION_EMOJI[purchase.status] || '🔄';
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
${emoji} <b>PURCHASE ${action.toUpperCase()}ED</b>

🔖 <b>Invoice:</b>  ${purchase.invoiceNumber || purchase._id?.toString().slice(-6)}
🏪 <b>Supplier:</b> ${purchase.supplier?.name || '—'}
💰 <b>Total:</b>    ${etb(purchase.totalAmount)}
📋 <b>Status:</b>   ${(purchase.status || '').toUpperCase()}
${action === 'receive' ? '\n📦 <b>Stock has been added to inventory.</b>' : ''}
👤 <b>By:</b>   ${actor?.name || '—'} (${actor?.role || ''})
🕐 <b>Time:</b> ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyPurchaseDeleted(purchase, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>PURCHASE ORDER DELETED</b>

🔖 <b>Invoice:</b>  ${purchase.invoiceNumber || '—'}
🏪 <b>Supplier:</b> ${purchase.supplier?.name || '—'}
💰 <b>Total:</b>    ${etb(purchase.totalAmount)}
📋 <b>Was:</b>      ${(purchase.status || '').toUpperCase()}

👤 <b>Deleted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── EMPLOYEES ─────────────────────────────────────────────────────

function notifyEmployeeCreated(emp, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
👷 <b>NEW EMPLOYEE ADDED</b>

🆔 <b>ID:</b>         ${escapeHtml(emp.employeeId || '—')}
👤 <b>Name:</b>       ${escapeHtml(emp.firstName)} ${escapeHtml(emp.lastName)}
🏢 <b>Department:</b> ${escapeHtml(emp.department || '—')}
💼 <b>Position:</b>   ${escapeHtml(emp.position || '—')}
📞 <b>Phone:</b>      ${escapeHtml(emp.phone || '—')}

🛠 <b>Added by:</b> ${escapeHtml(user?.name || '—')}
🕐 <b>Time:</b>     ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyEmployeeUpdated(emp, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
✏️ <b>EMPLOYEE UPDATED</b>

🆔 <b>ID:</b>         ${emp.employeeId || '—'}
👤 <b>Name:</b>       ${emp.firstName} ${emp.lastName}
🏢 <b>Department:</b> ${emp.department || '—'}
💼 <b>Position:</b>   ${emp.position || '—'}
📋 <b>Status:</b>     ${(emp.status || '').toUpperCase()}

🛠 <b>Updated by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyEmployeeDeleted(emp, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>EMPLOYEE REMOVED</b>

🆔 <b>ID:</b>         ${emp.employeeId || '—'}
👤 <b>Name:</b>       ${emp.firstName} ${emp.lastName}
🏢 <b>Department:</b> ${emp.department || '—'}

🛠 <b>Deleted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── STOCK REQUEST EXTRA EVENTS ────────────────────────────────────

function notifyStockRequestRejected(req, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
❌ <b>STOCK REQUEST REJECTED</b>

🔖 <b>Voucher:</b>    ${req.voucherNo || '—'}
🏢 <b>Department:</b> ${req.department}
📦 <b>Items:</b>      ${req.items?.length || 0} line(s)
💬 <b>Reason:</b>     ${req.rejectReason || '—'}

👤 <b>Rejected by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyStockRequestCancelled(req, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🚫 <b>STOCK REQUEST CANCELLED</b>

🔖 <b>Voucher:</b>    ${req.voucherNo || '—'}
🏢 <b>Department:</b> ${req.department}

👤 <b>Cancelled by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>         ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyStockRequestDeleted(req, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>STOCK REQUEST DELETED</b>

🔖 <b>Voucher:</b>    ${req.voucherNo || '—'}
🏢 <b>Department:</b> ${req.department}
📋 <b>Was:</b>        ${(req.status || '').toUpperCase()}

👤 <b>Deleted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── CONSUMPTION EXTRA EVENTS ──────────────────────────────────────

function notifyConsumptionVoided(record, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🔴 <b>CONSUMPTION VOIDED</b>

🔖 <b>Voucher:</b>     ${record.voucherNo || '—'}
🗂 <b>Category:</b>    ${record.category || '—'}
💰 <b>Recipe Cost:</b> ${etb(record.totalRecipeCost)}
${record.status === 'approved' ? '📦 <b>Stock has been reversed.</b>' : ''}
👤 <b>Voided by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>      ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

function notifyConsumptionDeleted(record, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑️ <b>CONSUMPTION DELETED</b>

🔖 <b>Voucher:</b>  ${record.voucherNo || '—'}
🗂 <b>Category:</b> ${record.category || '—'}

👤 <b>Deleted by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── PERMANENT DELETE ──────────────────────────────────────────────

function notifyPermanentDeleted(type, name, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
💥 <b>PERMANENTLY DELETED</b>

📂 <b>Type:</b> ${type}
📦 <b>Item:</b> ${name}
⚠️  This action is <b>irreversible</b>.

👤 <b>By:</b>   ${user?.name || '—'}
🕐 <b>Time:</b> ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── PASSWORD / PROFILE CHANGES ────────────────────────────────────

function notifyPasswordChanged(user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🔑 <b>PASSWORD CHANGED</b>

👤 <b>User:</b>  ${user.name}
📧 <b>Email:</b> ${user.email}
🎭 <b>Role:</b>  ${user.role?.toUpperCase()}

🕐 <b>Time:</b> ${now()}
━━━━━━━━━━━━━━━━━━━━`
  );
}

// ── STOCK ISSUE & REQUEST ─────────────────────────────────────────

function notifyStockRequestCreated(req, user) {
  const items = (req.items || []).map(i =>
    `  • ${i.material?.name || '—'} × <b>${i.requestedQty}</b> ${i.material?.unit || ''}`
  ).join('\n');
  const emoji = req.priority === 'urgent' ? '🚨' : '📋';
  sendTelegram(
    `🏨 <b>Baba Roti  CaféHotel</b>
━━━━━━━━━━━━━━━━━━━━
${emoji} <b>NEW STOCK REQUEST</b>

🔖 <b>Voucher:</b>    ${req.voucherNo || '—'}
🏢 <b>Department:</b> ${req.department}
⚡ <b>Priority:</b>   ${(req.priority || 'normal').toUpperCase()}
📋 <b>Status:</b>     PENDING

📦 <b>Items:</b>
${items || '  —'}

👤 <b>Requested by:</b> ${user?.name || '—'} (${user?.role || ''})
🕐 <b>Time:</b>         ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'stockRequests' }
  );
}

function notifyStockRequestApproved(req, user) {
  sendTelegram(
    `🏨 <b>Baba Roti  CaféHotel</b>
━━━━━━━━━━━━━━━━━━━━
✅ <b>STOCK REQUEST APPROVED</b>

🔖 <b>Voucher:</b>    ${req.voucherNo || '—'}
🏢 <b>Department:</b> ${req.department}
📦 <b>Items:</b>      ${req.items?.length || 0} line(s)
💰 <b>Total Cost:</b> ${etb(req.totalCost)}

👤 <b>Approved by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'stockRequests' }
  );
}

function notifyStockIssued(req, user) {
  const items = (req.items || []).map(i =>
    `  • ${i.material?.name || '—'} × <b>${i.issuedQty}</b> ${i.material?.unit || ''} — ${etb(i.totalCost)}`
  ).join('\n');
  sendTelegram(
    `🏨 <b>Baba Roti  CaféHotel</b>
━━━━━━━━━━━━━━━━━━━━
📤 <b>STOCK ISSUED</b>

🔖 <b>Voucher:</b>    ${req.voucherNo || '—'}
🏢 <b>Department:</b> ${req.department}
💰 <b>Total Cost:</b> ${etb(req.totalCost)}

📦 <b>Issued Items:</b>
${items || '  —'}

👤 <b>Issued by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>      ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'stockRequests' }
  );
}

// ── CONSUMPTION ───────────────────────────────────────────────────

const CATEGORY_EMOJI = {
  staff_meal: '🍽️',
  guest_entertainment: '🎉',
  owner_management: '👔',
  training_event: '📚',
  complimentary: '🎁',
  other: '📝',
};

const CATEGORY_LABELS_TG = {
  staff_meal: 'Staff Meal',
  guest_entertainment: 'Guest Entertainment',
  owner_management: 'Owner / Management',
  training_event: 'Training & Events',
  complimentary: 'Complimentary',
  other: 'Other',
};

function notifyConsumptionCreated(record, user) {
  const emoji = CATEGORY_EMOJI[record.category] || '🍽️';
  const label = CATEGORY_LABELS_TG[record.category] || record.category;
  const items = (record.items || []).map(i =>
    `  • ${i.product?.name || '—'} × <b>${i.quantity}</b>`
  ).join('\n');

  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
${emoji} <b>NEW CONSUMPTION RECORD</b>

🔖 <b>Voucher:</b>     ${record.voucherNo || '—'}
🗂 <b>Category:</b>    ${label}
👥 <b>Beneficiary:</b> ${record.beneficiary || '—'} (${record.pax || 1} pax)
🏢 <b>Department:</b>  ${record.department || '—'}
💰 <b>Recipe Cost:</b> ${etb(record.totalRecipeCost)}
📋 <b>Status:</b>      PENDING (awaiting approval)

🛒 <b>Items:</b>
${items || '  —'}

👤 <b>Recorded by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'consumption' }
  );
}

function notifyConsumptionApproved(record, user) {
  const emoji = CATEGORY_EMOJI[record.category] || '🍽️';
  const label = CATEGORY_LABELS_TG[record.category] || record.category;
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
✅ <b>CONSUMPTION APPROVED</b>

${emoji} <b>Category:</b>    ${label}
🔖 <b>Voucher:</b>     ${record.voucherNo || '—'}
👥 <b>Beneficiary:</b> ${record.beneficiary || '—'} (${record.pax || 1} pax)
💰 <b>Recipe Cost:</b> ${etb(record.totalRecipeCost)}
📦 <b>Stock has been deducted.</b>

👤 <b>Approved by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'consumption' }
  );
}

function notifyExpenseCreated(expense, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
💸 <b>NEW OVERHEAD EXPENSE RECORDED</b>

📝 <b>Item:</b>        ${expense.title}
🗂 <b>Category:</b>    ${expense.category}
💰 <b>Amount:</b>      ${etb(expense.amount)}
💳 <b>Payment:</b>     ${expense.paymentMethod || 'Cash'}
🏢 <b>Paid To:</b>     ${expense.paidTo || '—'}
🧾 <b>Ref/Bill #:</b>   ${expense.referenceNo || '—'}
${expense.notes ? `💬 <b>Notes:</b>      ${expense.notes}\n` : ''}
👤 <b>Recorded by:</b> ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'expenses' }
  );
}

function notifyExpenseDeleted(expense, user) {
  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
🗑 <b>EXPENSE MOVED TO RECYCLE BIN</b>

📝 <b>Item:</b>        ${expense.title}
🗂 <b>Category:</b>    ${expense.category}
💰 <b>Amount:</b>      ${etb(expense.amount)}

👤 <b>Deleted by:</b>  ${user?.name || '—'}
🕐 <b>Time:</b>        ${now()}
━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'expenses' }
  );
}

// ── Customer Digital Menu & Table Orders ─────────────────────────
function notifyCustomerOrder(order) {
  if (!order) return;
  const items = Array.isArray(order.items) ? order.items : [];
  const itemsList = items
    .map(p => `  • <b>${escapeHtml(p.productName || p.name || 'Item')}</b> x${p.quantity} (${Number(p.unitPrice || 0).toFixed(2)} ETB)`)
    .join('\n');
  const table = escapeHtml(order.tableLabel || order.tableNo || 'Table');
  const custName = escapeHtml(order.customerName || 'Walk-in Guest');
  const custPhone = escapeHtml(order.customerPhone || '');
  const orderCode = escapeHtml(order.orderNo || '');
  const total = Number(order.grandTotal || order.totalAmount || 0).toFixed(2);
  const notes = escapeHtml(order.tableNotes || '');

  sendTelegram(
    `🛎️ <b>NEW CUSTOMER ORDER RECEIVED!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🪑 <b>Table:</b> ${table}\n` +
    `🔢 <b>Order Code:</b> <code>#${orderCode}</code>\n` +
    `👤 <b>Customer:</b> ${custName}${custPhone ? ` (📞 ${custPhone})` : ''}\n` +
    `💰 <b>Grand Total:</b> <b>ETB ${total}</b>\n` +
    `📋 <b>Ordered Items (${items.length}):</b>\n${itemsList || '  • (No items listed)'}\n` +
    (notes ? `📝 <b>Special Instructions:</b> ${notes}\n` : '') +
    `🕐 <b>Time:</b> ${now()}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `<i>⚡ Transmitted instantly to Kitchen & Cashier POS for settlement.</i>`,
    { processKey: 'customerQrOrders', waiterUserId: order.waiter || order.waiterId, waiterChatId: order.waiterChatId }
  );
}

function notifyWaiterCall({ tableNo, action, customerName }) {
  const isBill = action === 'request_bill';
  const icon = isBill ? '💵' : '🛎️';
  const title = isBill ? 'CUSTOMER BILL REQUESTED' : 'CUSTOMER CALLED WAITER';
  const table = escapeHtml(tableNo || 'Table');
  const cust = escapeHtml(customerName || '');

  sendTelegram(
    `${icon} <b>${title}!</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🪑 <b>Table:</b> ${table}\n` +
    (cust ? `👤 <b>Customer:</b> ${cust}\n` : '') +
    `⚠️ <b>Alert:</b> ${isBill ? 'Customer has requested their bill for payment.' : 'Customer has called for waiter table assistance.'}\n` +
    `🕐 <b>Time:</b> ${now()}\n` +
    `━━━━━━━━━━━━━━━━━━━━`,
    { processKey: 'customerQrOrders' }
  );
}

function notifySalesImported(record, summary, user) {
  const count = record?.lines?.length || summary?.totalSoldProducts || 0;
  const rev = Number(record?.totalRevenue || summary?.totalRevenue || 0);
  const subTotal = Number(record?.subTotal ?? summary?.subTotal ?? rev);
  const addCharge = Number(record?.addCharge ?? summary?.addCharge ?? 0);
  const discount = Number(record?.discount ?? summary?.discount ?? 0);
  const totalTax = Number(record?.totalTax ?? summary?.totalTax ?? 0);
  const calcGrand = Math.round((subTotal + addCharge - discount + totalTax) * 100) / 100;
  const grandTotal = Number(record?.grandTotal ?? summary?.grandTotal ?? calcGrand);

  const ref = escapeHtml(record?.reference || 'POS Sales Import');
  const uName = escapeHtml(user?.name || 'Administrator');
  const skipped = summary?.skippedDuplicates || 0;
  const matched = summary?.matchedCount || 0;

  const formatBirr = (num) =>
    Number(num || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ETB';

  let financialBreakdown = '';
  if (addCharge > 0 || discount > 0 || totalTax > 0 || Math.abs(grandTotal - subTotal) > 0.01) {
    financialBreakdown =
      `💵 <b>Sub Total:</b> ${formatBirr(subTotal)}\n` +
      (addCharge > 0 ? `➕ <b>Add Charge:</b> ${formatBirr(addCharge)}\n` : '') +
      (discount > 0 ? `🏷️ <b>Discount:</b> -${formatBirr(discount)}\n` : '') +
      (totalTax > 0 ? `🏛️ <b>Total Tax (VAT):</b> ${formatBirr(totalTax)}\n` : '') +
      `💰 <b>Grand Total:</b> <b>${formatBirr(grandTotal)}</b>\n`;
  } else {
    financialBreakdown =
      `💵 <b>Sub Total:</b> ${formatBirr(subTotal)}\n` +
      `💰 <b>Grand Total:</b> <b>${formatBirr(grandTotal || rev)}</b>\n`;
  }

  const msg =
    `🏨 <b>${HOTEL}</b>\n` +
    `📥 <b>NEW SALES REPORT IMPORTED</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `📊 <b>Batch / Ref:</b> <code>${ref}</code>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `📑 <b>FINANCIAL BREAKDOWN:</b>\n` +
    financialBreakdown +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🧾 <b>Items Processed:</b> <b>${count}</b> sold products\n` +
    (matched > 0 ? `🥗 <b>Recipe Deductions:</b> <b>${matched}</b> items with stock updated\n` : '') +
    (skipped > 0 ? `⚠️ <b>Duplicates Skipped:</b> <b>${skipped}</b> existing codes jumped\n` : '') +
    `👤 <b>Imported By:</b> ${uName}\n` +
    `🕐 <b>Date & Time:</b> ${now()}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `⚡ <i>Daily live revenue & Menu Engineering updated.</i>`;

  // Always deliver POS Sales Import report to Admin (Hashim), Manager (Fuad), and Dev
  if (!BOT_TOKEN || BOT_TOKEN === 'your_bot_token_here') return;
  (async () => {
    try {
      const User = require('../models/User');
      const targetIds = new Set();
      const execUsers = await User.find({
        isActive: { $ne: false },
        $or: [
          { role: { $in: ['admin', 'manager', 'dev'] } },
          { name: /hashim|fuad/i },
        ],
      }).select('telegramChatId').lean();

      for (const u of execUsers) {
        const cId = cleanChatId(u.telegramChatId);
        if (cId && !permanentlySuppressedChats.has(cId)) targetIds.add(cId);
      }
      for (const fallbackId of [...ENV_CHAT_IDS, ...DEFAULT_FALLBACK_CHAT_IDS]) {
        const cId = cleanChatId(fallbackId);
        if (cId && !permanentlySuppressedChats.has(cId)) targetIds.add(cId);
      }
      for (const id of targetIds) {
        sendToOne(id, msg);
      }
    } catch (err) {
      console.warn('[Telegram] Sales import dispatch error:', err.message);
      sendTelegram(msg, { processKey: 'salesImport' });
    }
  })();
}

/**
 * Send Baba P Order (POS) Telegram notification strictly to Fuad, Hashim, and Dev only.
 */
function notifyPosOrder(msg) {
  if (!BOT_TOKEN || BOT_TOKEN === 'your_bot_token_here' || !msg) return;
  (async () => {
    try {
      const setting = await Setting.findOne().select('telegramNotifications telegramSubscribers').lean();
      if (setting?.telegramNotifications?.enabled === false) return;
      if (setting?.telegramNotifications?.processes?.posOrders === false) return;

      const User = require('../models/User');
      const targetIds = new Set();

      const execUsers = await User.find({
        isActive: { $ne: false },
        $or: [
          { role: 'dev' },
          { name: /hashim|fuad/i },
        ],
      }).select('telegramChatId').lean();

      for (const u of execUsers) {
        const cId = cleanChatId(u.telegramChatId);
        if (cId && !permanentlySuppressedChats.has(cId)) targetIds.add(cId);
      }

      if (Array.isArray(setting?.telegramSubscribers)) {
        for (const sub of setting.telegramSubscribers) {
          if (sub?.active === false) continue;
          if (/hashim|fuad/i.test(String(sub?.name || ''))) {
            const cId = cleanChatId(sub.chatId);
            if (cId && !permanentlySuppressedChats.has(cId)) targetIds.add(cId);
          }
        }
      }

      if (targetIds.size === 0) {
        for (const fallbackId of [...ENV_CHAT_IDS, ...DEFAULT_FALLBACK_CHAT_IDS]) {
          const cId = cleanChatId(fallbackId);
          if (cId && !permanentlySuppressedChats.has(cId)) targetIds.add(cId);
        }
      }

      for (const id of targetIds) {
        sendToOne(id, msg);
      }
    } catch (err) {
      console.warn('[Telegram] POS order dispatch error:', err.message);
    }
  })();
}

// ── Direct personal alert to the employee who ordered/received their staff meal ──
async function notifyPersonalStaffConsumption(record, performerUser) {
  try {
    const User = require('../models/User');
    const Setting = require('../models/Setting');
    const settings = await Setting.findOne().select('telegramNotificationSettings telegramSubscribers').lean();

    if (settings?.telegramNotificationSettings?.consumption === false) return;

    let targetChatId = null;
    let staffName = record.beneficiary || record.employee?.firstName || performerUser?.name || 'Staff';

    if (performerUser?.telegramChatId) {
      targetChatId = cleanChatId(performerUser.telegramChatId);
    }

    if (!targetChatId) {
      const empPhone = record.employee?.phone;
      const benName = (record.beneficiary || '').trim();

      const staff = await User.findOne({
        isActive: true,
        $or: [
          ...(empPhone ? [{ phone: empPhone }] : []),
          ...(benName ? [{ name: { $regex: `^${benName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } }] : []),
        ],
      }).select('telegramChatId name dailyMealLimit').lean();

      if (staff?.telegramChatId) {
        targetChatId = cleanChatId(staff.telegramChatId);
        if (staff.name) staffName = staff.name;
      }
    }

    if (!targetChatId && settings?.telegramSubscribers) {
      const empPhone = record.employee?.phone;
      const benName = (record.beneficiary || '').trim().toLowerCase();
      const sub = settings.telegramSubscribers.find(s =>
        (empPhone && s.phone && s.phone.includes(empPhone.slice(-9))) ||
        (benName && s.name && s.name.toLowerCase() === benName)
      );
      if (sub?.chatId) {
        targetChatId = cleanChatId(sub.chatId);
      }
    }

    if (!targetChatId) return;

    const itemsList = (record.items || []).map(i =>
      `  • <b>${i.product?.name || 'Meal Item'}</b> × <b>${i.quantity}</b> portion(s)`
    ).join('\n');

    const totalQty = (record.items || []).reduce((acc, i) => acc + (Number(i.quantity) || 1), 0);
    const limit = record.employee?.dailyMealLimit || 1;

    const text =
      `🏨 <b>Baba Roti Café</b>\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `🍽️ <b>YOUR STAFF MEAL ORDER RECORDED</b>\n\n` +
      `🔖 <b>Voucher No:</b> <code>${record.voucherNo || '—'}</code>\n` +
      `👤 <b>Staff:</b> <b>${staffName}</b>\n` +
      `📋 <b>Items Ordered:</b>\n${itemsList || '  • (Meal details)'}\n` +
      `⚡ <b>Status:</b> <b>${(record.status || 'APPROVED').toUpperCase()}</b>\n` +
      `📊 <b>Today's Portions:</b> ${totalQty} ordered (Daily Limit: ${limit})\n` +
      `🕐 <b>Time:</b> ${now()}\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `<i>💡 Tip: Send /myconsumption to this bot anytime to check your remaining quota.</i>`;

    await sendToOne(targetChatId, text);
  } catch (err) {
    console.warn('[Telegram] Personal staff consumption notify error:', err.message);
  }
}

// ── Over-limit staff meal attempt / override alert strictly for Admin & System Developer ──
function notifyStaffQuotaExceeded({
  staffName = 'Staff',
  department = '',
  actorName = '',
  actorRole = '',
  reason = '',
  itemsSummary = '',
  voucherNo = '',
  recordedOverLimit = false,
}) {
  const headerBadge = recordedOverLimit
    ? '🚨 <b>STAFF ATE BEYOND DAILY LIMIT (RECORDED)</b>'
    : '⚠️ <b>STAFF OVER-LIMIT MEAL ORDER ATTEMPT</b>';

  sendTelegram(
    `🏨 <b>${HOTEL}</b>
━━━━━━━━━━━━━━━━━━━━
${headerBadge}

👤 <b>Staff:</b>      <b>${staffName}</b>${department ? ` (${department})` : ''}
🧑‍💼 <b>Submitted by:</b> ${actorName || staffName}${actorRole ? ` (${actorRole})` : ''}
${voucherNo ? `🔖 <b>Voucher:</b>    <code>${voucherNo}</code>\n` : ''}🍽️ <b>Items:</b>      ${itemsSummary || '—'}
📌 <b>Details:</b>    ${reason || 'Daily meal/item allowance exceeded'}
🕐 <b>Time:</b>       ${now()}
━━━━━━━━━━━━━━━━━━━━
<i>Admin & System Developer Alert</i>`,
    { adminAndDevOnly: true }
  );
}

/**
 * Send a direct Telegram Bot highlight & guidance message whenever a staff member
 * is @mentioned in an announcement/comment or forwarded an announcement.
 */
async function notifyAnnouncementRecipientsTelegram({
  announcement,
  recipientUserIds = [],
  actorName = 'System Administrator',
  actionType = 'mention', // 'mention' | 'forward' | 'reply_mention'
  note = '',
}) {
  try {
    if (!BOT_TOKEN || BOT_TOKEN === 'your_bot_token_here') return { sent: 0, unlinked: [] };
    const cleanIds = [...new Set((recipientUserIds || []).map((id) => String(id)).filter(Boolean))];
    if (cleanIds.length === 0 || !announcement) return { sent: 0, unlinked: [] };

    const User = require('../models/User');
    const Employee = require('../models/Employee');

    const [users, devUsers, settings] = await Promise.all([
      User.find({ _id: { $in: cleanIds }, isActive: { $ne: false } })
        .select('_id name email phone telegramChatId employeeId')
        .lean(),
      User.find({ role: 'dev', isActive: { $ne: false }, telegramChatId: { $exists: true, $ne: '' } })
        .select('telegramChatId')
        .lean(),
      Setting.findOne().select('telegramSubscribers').lean(),
    ]);

    const subscribers = settings?.telegramSubscribers || [];
    const empIds = users.map((u) => u.employeeId).filter(Boolean);
    const employees = empIds.length
      ? await Employee.find({ _id: { $in: empIds } }).select('_id telegramChatId phone email name').lean()
      : [];
    const empMap = new Map(employees.map((e) => [String(e._id), e]));

    const isAppreciation = announcement.category === 'appreciation';
    const isQuestion = announcement.category === 'question';
    const QUESTION_MOOD_META = {
      curious: { icon: '🤔', label: 'QUICK QUESTION' },
      stuck: { icon: '🆘', label: 'NEED URGENT HELP' },
      bug: { icon: '🐞', label: 'SYSTEM ISSUE' },
      idea: { icon: '💡', label: 'IDEA / SUGGESTION' },
      support: { icon: '🙏', label: 'SUPPORT REQUEST' },
    };
    const priorityMeta = isAppreciation
      ? { icon: '🏆', label: announcement.awardBadge ? `APPRECIATION · ${announcement.awardBadge.toUpperCase()}` : 'STAFF APPRECIATION AWARD' }
      : isQuestion
        ? (QUESTION_MOOD_META[announcement.questionMood] || { icon: '❓', label: 'STAFF QUESTION' })
        : ({
          urgent: { icon: '🔴', label: 'URGENT' },
          medium: { icon: '🟡', label: 'MEDIUM' },
          normal: { icon: '🟢', label: 'NORMAL' },
        }[announcement.priority] || { icon: '📢', label: 'NOTICE' });

    const actionBadge = isAppreciation
      ? '🏆 Honored & Recognized'
      : isQuestion
        ? '❓ Asked in Information Portal'
        : actionType === 'forward'
          ? '↪️ Forwarded'
          : actionType === 'reply_mention'
            ? '💬 Staff Chat Mention'
            : '📣 Mentioned You';

    // Collapse multiple blank lines/whitespace into a clean, compact highlight snippet
    const cleanBody = String(announcement.message || '')
      .replace(/\*\*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const highlightExcerpt = cleanBody.length > 110 ? `${cleanBody.slice(0, 110)}…` : cleanBody;
    const basePortalUrl = (process.env.PUBLIC_URL || 'https://baba-roti-1.app.aletcloud.com').replace(/\/+$/, '');
    const portalLink = `${basePortalUrl}/information-portal${announcement._id ? `?highlight=${announcement._id}` : ''}`;

    const formatFirstName = (fullName) => {
      const cleaned = String(fullName || 'Staff').trim();
      if (!cleaned) return 'Staff';
      return cleaned.split(/\s+/)[0];
    };

    const noteLine = note ? `💬 <i>"${escapeHtml(String(note).trim().slice(0, 80))}"</i>\n` : '';
    const buildNoticeBody = (greetingHeader, extraFooter = '') =>
      `👋 <b>${escapeHtml(greetingHeader)}</b>\n\n` +
      `${priorityMeta.icon} <b>${priorityMeta.label}</b> · <b>${escapeHtml(announcement.title)}</b>\n` +
      `<blockquote>${escapeHtml(highlightExcerpt)}</blockquote>\n` +
      noteLine +
      `👉 Open <b>Information Portal</b> to read all notices: <a href="${portalLink}">Open System</a>\n` +
      `<i>${actionBadge} by ${escapeHtml(actorName)}</i>` +
      extraFooter;

    let sent = 0;
    const unlinked = [];
    const sentToChatIds = new Set();
    const deliveryTags = [];

    for (const u of users) {
      const firstName = formatFirstName(u.name);
      let targetChatId = cleanChatId(u.telegramChatId);

      if (!targetChatId && u.employeeId) {
        const linkedEmp = empMap.get(String(u.employeeId));
        if (linkedEmp?.telegramChatId) targetChatId = cleanChatId(linkedEmp.telegramChatId);
      }

      if (!targetChatId && subscribers.length > 0) {
        const uPhone = (u.phone || '').replace(/\D/g, '').slice(-9);
        const uEmail = (u.email || '').toLowerCase().trim();
        const uName = (u.name || '').toLowerCase().trim();
        const sub = subscribers.find((s) => {
          const sPhone = (s.phone || '').replace(/\D/g, '').slice(-9);
          const sUser = (s.username || '').toLowerCase().trim();
          const sName = (s.name || '').toLowerCase().trim();
          return (
            (uPhone && sPhone && sPhone === uPhone) ||
            (uEmail && (sUser === uEmail || sName === uEmail)) ||
            (uName && sName === uName)
          );
        });
        if (sub?.chatId) targetChatId = cleanChatId(sub.chatId);
      }

      if (!targetChatId || permanentlySuppressedChats.has(targetChatId)) {
        unlinked.push(u.name || 'Staff');
        deliveryTags.push(`${escapeHtml(firstName)} (Portal)`);
        continue;
      }

      const personalText = buildNoticeBody(`Dear ${firstName},`);
      const res = await sendToOne(targetChatId, personalText);
      if (res?.ok) {
        sent += 1;
        sentToChatIds.add(targetChatId);
        deliveryTags.push(`${escapeHtml(firstName)} ✅`);
      } else {
        unlinked.push(u.name || 'Staff');
        deliveryTags.push(`${escapeHtml(firstName)} ⚠️`);
      }
    }

    // Always copy System Developer chats so Developer sees all forwarded/mentioned staff notices
    // (excludes OTP codes which remain strictly private per user in authController)
    const devChatIds = new Set();
    for (const d of devUsers || []) {
      const c = cleanChatId(d.telegramChatId);
      if (c && !permanentlySuppressedChats.has(c)) devChatIds.add(c);
    }
    for (const fallbackId of [...ENV_CHAT_IDS, ...DEFAULT_FALLBACK_CHAT_IDS]) {
      const c = cleanChatId(fallbackId);
      if (c && !permanentlySuppressedChats.has(c)) devChatIds.add(c);
    }

    const dearNames = users.map((u) => `Dear ${formatFirstName(u.name)}`).join(', ');
    const devGreeting = `${dearNames || 'Dear Team'},`;
    const devFooter = `\n👀 <i>Dev: ${deliveryTags.join(', ')}</i>`;
    const devText = buildNoticeBody(devGreeting, devFooter);

    for (const devChatId of devChatIds) {
      // Avoid duplicate message if Developer was the sole selected recipient and already received it
      if (users.length === 1 && sentToChatIds.has(devChatId)) continue;
      const devRes = await sendToOne(devChatId, devText);
      if (devRes?.ok) sent += 1;
    }

    return { sent, unlinked };
  } catch (err) {
    console.warn('[Telegram] Portal mention/forward notify error:', err.message);
    return { sent: 0, unlinked: [] };
  }
}

// ─────────────────────────────────────────────────────────────────
module.exports = {
  HOTEL,
  sendToOne,
  sendMessage: sendToOne,
  sendTelegram,
  sendNotification: sendTelegram,
  getChatIds,
  notifyPersonalStaffConsumption,
  notifyPosOrder,
  notifyCustomerOrder,
  notifyWaiterCall,
  notifyLogin,
  notifyUserCreated,
  notifyUserStatusChanged,
  notifyUserRoleChanged,
  notifyUserDeleted,
  notifyTransaction,
  notifyTransactionUpdated,
  notifyTransactionAdvanced,
  notifyTransactionDeleted,
  notifyMaterialCreated,
  notifyMaterialUpdated,
  notifyMaterialDeleted,
  notifyBulkDeleted,
  notifySupplierCreated,
  notifySupplierUpdated,
  notifySupplierDeleted,
  notifyProductCreated,
  notifyProductUpdated,
  notifyProductDeleted,
  notifySettingsChanged,
  notifyRestored,
  notifyBinEmptied,
  notifyInventoryCountSubmitted,
  notifyInventoryCountApproved,
  notifyConsumptionCreated,
  notifyConsumptionApproved,
  notifyStaffQuotaExceeded,
  notifyAnnouncementRecipientsTelegram,
  notifyStockRequestCreated,
  notifyStockRequestApproved,
  notifyStockIssued,
  notifySalesImported,
  // New
  notifyPurchaseCreated,
  notifyPurchaseAdvanced,
  notifyPurchaseDeleted,
  notifyEmployeeCreated,
  notifyEmployeeUpdated,
  notifyEmployeeDeleted,
  notifyStockRequestRejected,
  notifyStockRequestCancelled,
  notifyStockRequestDeleted,
  notifyConsumptionVoided,
  notifyConsumptionDeleted,
  notifyPermanentDeleted,
  notifyPasswordChanged,
  notifyExpenseCreated,
  notifyExpenseDeleted,
};

