const Announcement = require('../models/Announcement');
const Setting = require('../models/Setting');
const User = require('../models/User');
const Product = require('../models/Product');
const RawMaterial = require('../models/RawMaterial');
const ActivityLog = require('../models/ActivityLog');

function getAddisNowParts() {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const timeStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    weekday: 'short',
  }).format(now); // e.g. 'Mon'
  return { dateStr, timeStr, weekday };
}

async function gatherWeeklySystemStats() {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [products, materials, performersAgg] = await Promise.all([
    Product.find({ deletedAt: null, isActive: { $ne: false } })
      .select('name code category ingredients')
      .sort({ name: 1 })
      .lean(),
    RawMaterial.find({ deletedAt: null, isActive: { $ne: false } })
      .select('name unit currentStock reorderLevel station')
      .sort({ currentStock: 1, name: 1 })
      .lean(),
    ActivityLog.aggregate([
      {
        $match: {
          createdAt: { $gte: sevenDaysAgo },
          userName: { $nin: ['', null, 'System'] },
          userRole: { $ne: 'dev' },
        },
      },
      {
        $group: {
          _id: { user: '$user', name: '$userName', role: '$userRole' },
          actionsCount: { $sum: 1 },
        },
      },
      { $sort: { actionsCount: -1 } },
      { $limit: 5 },
    ]),
  ]);

  const hasRecipe = [];
  const noRecipe = [];
  for (const p of products) {
    if (Array.isArray(p.ingredients) && p.ingredients.length > 0) {
      hasRecipe.push(p);
    } else {
      noRecipe.push({ name: p.name, code: p.code || '', category: p.category || '' });
    }
  }

  const outOfStock = [];
  const lowStock = [];
  for (const m of materials) {
    const qty = Number(m.currentStock) || 0;
    const reorder = Number(m.reorderLevel) || 0;
    if (qty <= 0) {
      outOfStock.push({ name: m.name, unit: m.unit || '', station: m.station || 'main' });
    } else if (qty <= reorder) {
      lowStock.push({ name: m.name, currentStock: qty, reorderLevel: reorder, unit: m.unit || '' });
    }
  }

  const topPerformers = performersAgg.map((p) => ({
    userId: p._id?.user || null,
    name: p._id?.name || 'Staff',
    role: p._id?.role || '',
    actionsCount: p.actionsCount || 0,
  }));

  return {
    totalProducts: products.length,
    hasRecipeCount: hasRecipe.length,
    noRecipeCount: noRecipe.length,
    noRecipeItems: noRecipe.slice(0, 15),
    totalMaterials: materials.length,
    outOfStockCount: outOfStock.length,
    lowStockCount: lowStock.length,
    outOfStockItems: outOfStock.slice(0, 15),
    lowStockItems: lowStock.slice(0, 10),
    topPerformers,
  };
}

function buildWeeklyDigestText(stats, opts = {}) {
  const { includeRecipes = true, includeStock = true, includePerformers = true, isTest = false } = opts;
  const lines = [
    `☀️ Good Morning Baba Roti Team!${isTest ? ' (System Test Digest)' : ''}`,
    '',
    'Here is our Weekly Monday System Health, Menu Recipe, Stock & Top Performers Summary:',
    '',
  ];

  if (includeRecipes) {
    lines.push(`🍽️ MENU RECIPES STATUS (${stats.totalProducts} Active Menu Items):`);
    lines.push(`• ✅ Has Recipe: ${stats.hasRecipeCount} items`);
    lines.push(`• ⚠️ No Recipe: ${stats.noRecipeCount} items`);
    if (stats.noRecipeItems.length > 0) {
      lines.push(
        `  Missing recipes: ${stats.noRecipeItems.slice(0, 6).map((i) => i.name).join(', ')}${
          stats.noRecipeCount > 6 ? ` (+${stats.noRecipeCount - 6} more)` : ''
        }`
      );
    }
    lines.push('');
  }

  if (includeStock) {
    lines.push(`📦 RAW MATERIAL STOCK LEVELS (${stats.totalMaterials} Active Materials):`);
    lines.push(`• 🚨 Out of Stock: ${stats.outOfStockCount} items`);
    lines.push(`• 🟡 Low Stock: ${stats.lowStockCount} items`);
    if (stats.outOfStockItems.length > 0) {
      lines.push(
        `  Out of stock: ${stats.outOfStockItems.slice(0, 6).map((i) => i.name).join(', ')}${
          stats.outOfStockCount > 6 ? ` (+${stats.outOfStockCount - 6} more)` : ''
        }`
      );
    }
    lines.push('');
  }

  if (includePerformers && stats.topPerformers.length > 0) {
    lines.push('🏆 TOP SYSTEM PERFORMERS (Last 7 Days):');
    const medals = ['🥇', '🥈', '🥉', '⭐', '⭐'];
    stats.topPerformers.forEach((p, idx) => {
      lines.push(`${medals[idx] || '•'} ${p.name}${p.role ? ` (${p.role})` : ''} — ${p.actionsCount} actions`);
    });
    lines.push('');
  }

  lines.push('💡 Let’s keep recipes updated, restock out-of-stock items promptly, and continue great teamwork!');

  return {
    title: `📊 Weekly Monday System Digest — Recipes, Stock & Top Performers`,
    message: lines.join('\n').trim(),
  };
}

async function checkAndPostWeeklyDigest({ force = false, triggeredBy = null } = {}) {
  let settings = await Setting.findOne();
  if (!settings) settings = await Setting.create({});

  const { dateStr, timeStr, weekday } = getAddisNowParts();
  const scheduledTime = String(settings.weeklyDigestTime || '08:00').padStart(5, '0');

  if (!force) {
    if (settings.weeklyDigestEnabled === false) {
      return { skipped: true, reason: 'disabled' };
    }
    if (weekday !== 'Mon') {
      return { skipped: true, reason: 'not_monday' };
    }
    if (timeStr < scheduledTime) {
      return { skipped: true, reason: 'before_scheduled_time' };
    }
    if (settings.lastWeeklyDigestDate === dateStr) {
      return { skipped: true, reason: 'already_posted_this_monday' };
    }
    const existing = await Announcement.findOne({
      category: 'weekly_digest',
      activeDate: dateStr,
      isActive: true,
    })
      .select('_id')
      .lean();
    if (existing) {
      settings.lastWeeklyDigestDate = dateStr;
      await settings.save().catch(() => {});
      return { skipped: true, reason: 'already_posted_this_monday' };
    }
  }

  const includeRecipes = settings.weeklyDigestIncludeRecipes !== false;
  const includeStock = settings.weeklyDigestIncludeStock !== false;
  const includePerformers = settings.weeklyDigestIncludePerformers !== false;

  const stats = await gatherWeeklySystemStats();
  const { title, message } = buildWeeklyDigestText(stats, {
    includeRecipes,
    includeStock,
    includePerformers,
    isTest: force,
  });

  let poster = triggeredBy;
  if (!poster) {
    poster = await User.findOne({ role: { $in: ['admin', 'dev'] }, isActive: { $ne: false } })
      .select('_id name role')
      .sort({ role: 1 })
      .lean();
  }

  const created = await Announcement.create({
    title,
    message,
    priority: 'normal',
    category: 'weekly_digest',
    weeklyDigestSnapshot: {
      ...stats,
      includeRecipes,
      includeStock,
      includePerformers,
    },
    audienceType: 'all',
    targetUsers: [],
    mentions: [],
    requireAcknowledge: true,
    showOnLogin: true,
    pinned: false,
    isActive: true,
    activeDate: dateStr,
    postedBy: poster?._id || null,
    postedByName: triggeredBy?.name || 'Baba Roti Weekly Digest',
    postedByRole: triggeredBy?.role || 'system',
  });

  if (!force) {
    settings.lastWeeklyDigestDate = dateStr;
    await settings.save().catch(() => {});
  }

  const populated = await Announcement.findById(created._id)
    .populate('postedBy', 'name role avatar')
    .lean();

  console.log(
    `[WEEKLY-DIGEST] Posted weekly digest (recipes: ${stats.hasRecipeCount}/${stats.totalProducts}, outOfStock: ${stats.outOfStockCount}, topPerformer: ${stats.topPerformers[0]?.name || 'N/A'}).`
  );

  return {
    skipped: false,
    announcement: populated,
    stats,
  };
}

module.exports = {
  gatherWeeklySystemStats,
  checkAndPostWeeklyDigest,
};
