const asyncHandler = require('express-async-handler');
const bcrypt = require('bcryptjs');
const Consumption = require('../models/Consumption');
const { CONSUMPTION_CATEGORIES, CATEGORY_LABELS } = require('../models/Consumption');
const Product = require('../models/Product');
const RawMaterial = require('../models/RawMaterial');
const User = require('../models/User');
const { invalidateDashboardCache } = require('./dashboardController');
const { clearContextCache } = require('../utils/systemContextService');
const tg = require('../utils/telegramNotifier');
const notify = require('../utils/notificationHelper');
const { determineProductStation, determineMaterialStation } = require('../utils/stationHelper');
const { convertUnit } = require('../utils/unitConverter');
const Setting = require('../models/Setting');

// ── Auto voucher number ───────────────────────────────────────────
const generateVoucherNo = async () => {
  const count = await Consumption.countDocuments();
  return `CONS-${String(count + 1).padStart(5, '0')}`;
};

const formatOrdinal = (n) => {
  const num = Number(n) || 0;
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
  const mod10 = num % 10;
  if (mod10 === 1) return `${num}st`;
  if (mod10 === 2) return `${num}nd`;
  if (mod10 === 3) return `${num}rd`;
  return `${num}th`;
};

const limitAlertCooldownMap = new Map();

function announceStaffOverLimit({
  staffName,
  department,
  actor,
  itemsSummary,
  reason,
  recordedOverLimit = false,
  voucherNo = '',
  entityId = '',
}) {
  // Prevent duplicate spam when a blocked staff retries within 30 seconds
  if (!recordedOverLimit) {
    const key = `${String(actor?._id || staffName).toLowerCase()}:${reason}`;
    const lastAt = limitAlertCooldownMap.get(key) || 0;
    if (Date.now() - lastAt < 30000) return;
    limitAlertCooldownMap.set(key, Date.now());
  }

  const title = recordedOverLimit
    ? '🚨 Staff Consumed Meal Over Daily Limit'
    : '⚠️ Staff Over-Limit Meal Attempt';
  const msg = recordedOverLimit
    ? `${staffName} consumed ${itemsSummary} beyond daily limit (${reason})${voucherNo ? ` — Voucher ${voucherNo}` : ''}.`
    : `${staffName} tried to order ${itemsSummary} over daily allowance (${reason}).`;

  notify.push({
    type: 'consumption',
    title,
    message: msg,
    icon: recordedOverLimit ? '🚨' : '⚠️',
    link: '/consumption',
    entityId: entityId || '',
    voucherNo: voucherNo || '',
    severity: 'warning',
    userId: actor?._id,
    allowedRoles: ['admin', 'dev'],
  });

  if (typeof tg.notifyStaffQuotaExceeded === 'function') {
    tg.notifyStaffQuotaExceeded({
      staffName,
      department,
      actorName: actor?.name || staffName,
      actorRole: actor?.role || '',
      reason,
      itemsSummary,
      voucherNo,
      recordedOverLimit,
    });
  }
}

// ── Helper: deduct raw materials based on product recipes ─────────
async function applyConsumptionStock(items, reverse = false, actor = null) {
  let settings = null;
  try {
    settings = await Setting.findOne().lean();
  } catch (_) { }

  for (const item of items) {
    const product = await Product.findById(item.product)
      .populate('ingredients.material', 'name unit category storeLocation currentStock mainStoreStock kitchenStock barStock unitCost');
    if (!product) continue;

    if (product.ingredients && product.ingredients.length > 0) {
      for (const ing of product.ingredients) {
        const mat = await RawMaterial.findById(ing.material._id || ing.material);
        if (!mat) continue;
        const recipeQty = (Number(ing.quantity) || 0) * (Number(item.quantity) || 0);
        const recipeUnit = (ing.unit || mat.unit || '').trim();
        const qty = convertUnit(recipeQty, recipeUnit, mat.unit);

        const prodStation = product ? determineProductStation(product, settings?.stationCategoryMapping) : null;
        const targetStation = mat.isProduced && mat.productionStation && mat.productionStation !== 'none'
          ? mat.productionStation
          : determineMaterialStation(mat, settings?.stationCategoryMapping, prodStation);

        if (targetStation === 'bar') {
          mat.barStock = Math.max(0, Number(mat.barStock || 0) + (reverse ? qty : -qty));
        } else if (targetStation === 'kitchen') {
          mat.kitchenStock = Math.max(0, Number(mat.kitchenStock || 0) + (reverse ? qty : -qty));
        } else {
          mat.mainStoreStock = Math.max(0, Number(mat.mainStoreStock || 0) + (reverse ? qty : -qty));
        }
        mat.currentStock = Math.max(0, (mat.mainStoreStock || 0) + (mat.kitchenStock || 0) + (mat.barStock || 0));
        if (actor) {
          mat.updatedBy = actor._id || null;
          mat.updatedByName = actor.name || mat.updatedByName;
          mat.updatedByRole = actor.role || mat.updatedByRole;
        }
        await mat.save();
      }
    } else {
      // Direct raw material match (e.g. single-stock bakery item, bottled drink, or retail item)
      const directMat = await RawMaterial.findOne({
        $or: [
          { name: new RegExp(`^${product.name.trim()}$`, 'i') },
          ...(product.code ? [{ code: product.code }] : []),
        ],
        deletedAt: null,
      });

      if (directMat) {
        const qty = Number(item.quantity) || 1;
        const prodStation = product ? determineProductStation(product, settings?.stationCategoryMapping) : null;
        const targetStation = directMat.isProduced && directMat.productionStation && directMat.productionStation !== 'none'
          ? directMat.productionStation
          : determineMaterialStation(directMat, settings?.stationCategoryMapping, prodStation);

        if (targetStation === 'bar') {
          directMat.barStock = Math.max(0, Number(directMat.barStock || 0) + (reverse ? qty : -qty));
        } else if (targetStation === 'kitchen') {
          directMat.kitchenStock = Math.max(0, Number(directMat.kitchenStock || 0) + (reverse ? qty : -qty));
        } else {
          directMat.mainStoreStock = Math.max(0, Number(directMat.mainStoreStock || 0) + (reverse ? qty : -qty));
        }
        directMat.currentStock = Math.max(0, (directMat.mainStoreStock || 0) + (directMat.kitchenStock || 0) + (directMat.barStock || 0));
        if (actor) {
          directMat.updatedBy = actor._id || null;
          directMat.updatedByName = actor.name || directMat.updatedByName;
          directMat.updatedByRole = actor.role || directMat.updatedByRole;
        }
        await directMat.save();
      }
    }
  }
}

function isDrinkCategoryProduct(p) {
  const pc = String(p?.parentCategory || '').toLowerCase();
  const cat = String(p?.category || '').toLowerCase();
  return pc === 'beverage' || pc === 'juices' || /hot drink|cold drink|juice|soft drink/.test(cat);
}

// ── GET /api/consumption ──────────────────────────────────────────
const getConsumptions = asyncHandler(async (req, res) => {
  const { category, status, from, to } = req.query;
  // No deletedAt filter in DB query — filter in JS to handle all storage variants
  const filter = {};
  if (category) filter.category = category;
  if (status) filter.status = status;
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = new Date(from);
    if (to) filter.date.$lte = new Date(new Date(to).setHours(23, 59, 59, 999));
  }

  const records = await Consumption.find(filter)
    .populate('items.product', 'name code uom parentCategory category')
    .populate('performedBy', 'name')
    .populate('approvedBy', 'name')
    .populate('employee', 'firstName lastName department position dailyMealLimit mealLimits allowedProducts mealsDisabled')
    .sort({ date: -1 })
    .lean();

  // Filter out soft-deleted records in JS (handles null, undefined, and missing field)
  const active = (records || []).filter(r => !r.deletedAt);
  res.json(active);
});

// ── GET /api/consumption/:id ──────────────────────────────────────
const getConsumptionById = asyncHandler(async (req, res) => {
  const record = await Consumption.findById(req.params.id)
    .populate({ path: 'items.product', populate: { path: 'ingredients.material', select: 'name unit unitCost' } })
    .populate('performedBy', 'name role')
    .populate('approvedBy', 'name role')
    .populate('trail.by', 'name')
    .lean();
  if (!record) { res.status(404); throw new Error('Consumption record not found'); }
  res.json(record);
});

// ── POST /api/consumption ─────────────────────────────────────────
const createConsumption = asyncHandler(async (req, res) => {
  const {
    category, date, beneficiary, pax, department,
    items = [], notes, voucherNo,
  } = req.body;

  if (!category || !CONSUMPTION_CATEGORIES.includes(category)) {
    res.status(400); throw new Error('Invalid category');
  }
  if (!items.length) { res.status(400); throw new Error('At least one product is required'); }

  // Security Gate: Non-staff-meal categories (guest_entertainment, owner_management, training_events, complimentary, other)
  // are enabled by default ONLY for admin and dev. Other staff must be explicitly allowed.
  if (category !== 'staff_meal' && !['admin', 'dev'].includes(req.user?.role)) {
    let allowedCats = Array.isArray(req.user?.allowedConsumptionCategories) ? req.user.allowedConsumptionCategories : [];
    if (!allowedCats.includes(category)) {
      const empQuery = [];
      if (req.user?.email) empQuery.push({ email: req.user.email.toLowerCase(), deletedAt: null });
      if (req.user?.employeeId) empQuery.push({ employeeId: req.user.employeeId, deletedAt: null });
      if (empQuery.length > 0) {
        const empRec = await Employee.findOne({ $or: empQuery }).select('allowedConsumptionCategories').lean();
        if (Array.isArray(empRec?.allowedConsumptionCategories)) {
          allowedCats = empRec.allowedConsumptionCategories;
        }
      }
    }
    if (!allowedCats.includes(category)) {
      res.status(403);
      throw new Error(`Access denied: "${category}" is disabled for your account. Only Staff Meal is permitted unless granted by Admin or Developer.`);
    }
  }

  // Resolve products + compute costs
  let totalRecipeCost = 0;
  const resolvedItems = [];
  const resolvedProductDocs = {};
  for (const item of items) {
    const product = await Product.findById(item.product)
      .populate('ingredients.material', 'name unit unitCost');
    if (!product) { res.status(404); throw new Error(`Product not found: ${item.product}`); }
    resolvedProductDocs[String(product._id)] = product;

    let recipeCost = (product.ingredients || []).reduce((sum, ing) => {
      const baseQty = convertUnit(ing.quantity || 0, ing.unit || ing.material?.unit, ing.material?.unit);
      return sum + (ing.material?.unitCost ?? 0) * baseQty;
    }, 0);

    if (recipeCost === 0 && (!product.ingredients || product.ingredients.length === 0)) {
      const directMat = await RawMaterial.findOne({
        $or: [
          { name: new RegExp(`^${product.name.trim()}$`, 'i') },
          ...(product.code ? [{ code: product.code }] : []),
        ],
        deletedAt: null,
      }).lean();
      if (directMat?.unitCost) {
        recipeCost = Number(directMat.unitCost) || 0;
      }
    }

    const totalCost = recipeCost * Number(item.quantity);
    totalRecipeCost += totalCost;

    resolvedItems.push({
      product: product._id,
      quantity: Number(item.quantity),
      recipeCost,
      totalCost,
    });
  }

  const isStaffMeal = category === 'staff_meal';

  // ── Staff Meal Daily Quota & Frequency Validation ──────────────────────────
  let employeeDoc = null;
  let overLimitWarnings = [];
  if (isStaffMeal) {
    const Employee = require('../models/Employee');
    if (req.body.employee) {
      employeeDoc = await Employee.findById(req.body.employee);
    } else if (beneficiary) {
      const parts = beneficiary.trim().split(/\s+/);
      if (parts.length >= 2) {
        employeeDoc = await Employee.findOne({
          firstName: new RegExp(`^${parts[0]}$`, 'i'),
          lastName: new RegExp(`^${parts.slice(1).join(' ')}$`, 'i'),
          deletedAt: null,
        });
      }
      if (!employeeDoc) {
        employeeDoc = await Employee.findOne({
          $or: [
            { employeeId: beneficiary.trim() },
            { email: beneficiary.trim().toLowerCase() },
          ],
          deletedAt: null,
        });
      }
    }
    if (!employeeDoc && req.user) {
      const User = require('../models/User');
      const u = await User.findById(req.user._id).lean();
      if (u?.employeeId) {
        employeeDoc = await Employee.findOne({ employeeId: u.employeeId, deletedAt: null });
      }
      if (!employeeDoc && req.user.email) {
        employeeDoc = await Employee.findOne({ email: req.user.email.toLowerCase(), deletedAt: null });
      }
    }

    if (employeeDoc?._id) {
      employeeDoc = await Employee.findById(employeeDoc._id)
        .populate('allowedProducts', 'parentCategory category');
    }

    if (employeeDoc?.mealsDisabled || (!employeeDoc && req.user?.mealsDisabled)) {
      res.status(403);
      throw new Error(`Not allowed: ${beneficiary || 'This employee'} is restricted and not allowed any staff meals.`);
    }

    // Check today's existing consumption for this employee against system calendar day
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const allowedProdsList = Array.isArray(employeeDoc?.allowedProducts) ? employeeDoc.allowedProducts : [];
    const allowedSet = new Set(allowedProdsList.map(p => String(p?._id || p)));
    const hasAllowedFood = allowedProdsList.length === 0
      ? true
      : allowedProdsList.some(p => !isDrinkCategoryProduct(p));

    if (!['admin', 'dev'].includes(req.user.role) && allowedSet.size > 0) {
      for (const itm of items) {
        if (!allowedSet.has(String(itm.product))) {
          const pName = resolvedProductDocs[String(itm.product)]?.name || 'this item';
          res.status(403);
          throw new Error(`Not allowed: "${pName}" is not included in ${beneficiary || 'your'} staff consumption allowance.`);
        }
      }
    }

    const empMatchConditions = [];
    if (employeeDoc?._id) empMatchConditions.push({ employee: employeeDoc._id });
    if (beneficiary) empMatchConditions.push({ beneficiary: beneficiary.trim() });
    if (!['admin', 'dev'].includes(req.user.role)) empMatchConditions.push({ performedBy: req.user._id });

    if (empMatchConditions.length > 0) {
      const todayRecords = await Consumption.find({
        category: 'staff_meal',
        status: { $in: ['pending', 'approved'] },
        deletedAt: null,
        date: { $gte: startOfDay, $lte: endOfDay },
        $or: empMatchConditions,
      })
        .populate('items.product', 'parentCategory category')
        .lean();

      let totalPortionsConsumedToday = 0;
      let totalMealPortionsConsumedToday = 0;
      const productUsageToday = {};
      for (const rec of todayRecords) {
        for (const itm of rec.items || []) {
          const prodObj = itm.product;
          const pId = String(prodObj?._id || prodObj);
          const q = Number(itm.quantity) || 1;
          totalPortionsConsumedToday += q;
          if (!isDrinkCategoryProduct(prodObj)) {
            totalMealPortionsConsumedToday += q;
          }
          productUsageToday[pId] = (productUsageToday[pId] || 0) + q;
        }
      }

      const overallDailyLimit = Number(employeeDoc?.dailyMealLimit) || 1;
      const mealLimitsMap = {};
      for (const ml of employeeDoc?.mealLimits || []) {
        const pId = String(ml.product?._id || ml.product);
        mealLimitsMap[pId] = Number(ml.maxPerDay) || 1;
      }

      let requestedNewPortions = 0;
      let requestedNewMealPortions = 0;
      const isPrivilegedActor = ['admin', 'dev'].includes(req.user.role);
      const staffLabel = beneficiary || `${employeeDoc?.firstName || ''} ${employeeDoc?.lastName || ''}`.trim() || req.user?.name || 'Staff';
      const requestedSummary = items
        .map(it => `${resolvedProductDocs[String(it.product)]?.name || 'Item'} ×${Number(it.quantity) || 1}`)
        .join(', ');

      for (const itm of items) {
        const pId = String(itm.product);
        const reqQty = Number(itm.quantity) || 1;
        const prodDoc = resolvedProductDocs[pId];
        requestedNewPortions += reqQty;
        if (!isDrinkCategoryProduct(prodDoc)) {
          requestedNewMealPortions += reqQty;
        }

        const maxForThisItem = mealLimitsMap[pId] || 1;
        const usedForThisItem = productUsageToday[pId] || 0;

        if (usedForThisItem + reqQty > maxForThisItem) {
          const pName = prodDoc?.name || 'this item';
          const nthAttempt = formatOrdinal(usedForThisItem + reqQty);
          const itemReason = `${pName} is allowed ${maxForThisItem} per day (already ${usedForThisItem}/${maxForThisItem} used today — ${nthAttempt} time)`;

          if (!isPrivilegedActor) {
            announceStaffOverLimit({
              staffName: staffLabel,
              department: department || employeeDoc?.department || '',
              actor: req.user,
              itemsSummary: requestedSummary,
              reason: itemReason,
              recordedOverLimit: false,
            });
            res.status(400);
            throw new Error(
              `⚠️ Warning: "${pName}" is allowed ${maxForThisItem} per day (you have already used ${usedForThisItem}/${maxForThisItem} today — cannot order a ${nthAttempt} time). Admin & System Developer have been notified.`
            );
          } else {
            overLimitWarnings.push(itemReason);
          }
        }
      }

      const effectiveConsumedToday = hasAllowedFood ? totalMealPortionsConsumedToday : totalPortionsConsumedToday;
      const effectiveNewPortions = hasAllowedFood ? requestedNewMealPortions : requestedNewPortions;

      if (effectiveNewPortions > 0 && effectiveConsumedToday + effectiveNewPortions > overallDailyLimit) {
        const mealWord = hasAllowedFood ? 'meal' : 'drink';
        const nthMeal = formatOrdinal(effectiveConsumedToday + effectiveNewPortions);
        const quotaReason = `Daily ${mealWord} quota is ${overallDailyLimit}/day (already ${effectiveConsumedToday}/${overallDailyLimit} used today — ${nthMeal} ${mealWord})`;

        if (!isPrivilegedActor) {
          announceStaffOverLimit({
            staffName: staffLabel,
            department: department || employeeDoc?.department || '',
            actor: req.user,
            itemsSummary: requestedSummary,
            reason: quotaReason,
            recordedOverLimit: false,
          });
          res.status(400);
          throw new Error(
            `⚠️ Warning: Daily ${mealWord} quota reached (${effectiveConsumedToday}/${overallDailyLimit} used today — cannot order a ${nthMeal} ${mealWord}). Admin & System Developer have been notified.`
          );
        } else {
          overLimitWarnings.push(quotaReason);
        }
      }
    }
  }

  const shouldAutoApprove = req.body.autoApprove !== undefined ? Boolean(req.body.autoApprove) : isStaffMeal;

  const parsedDate = date ? new Date(date) : new Date();

  const record = await Consumption.create({
    voucherNo: voucherNo || (await generateVoucherNo()),
    category,
    date: Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
    beneficiary: beneficiary || '',
    employee: employeeDoc?._id || req.body.employee || undefined,
    pax: Number(pax) || 1,
    department: department || '',
    items: resolvedItems,
    totalRecipeCost,
    notes: notes || '',
    performedBy: req.user._id,
    status: shouldAutoApprove ? 'approved' : 'pending',
    approvedBy: shouldAutoApprove ? req.user._id : undefined,
    approvedAt: shouldAutoApprove ? new Date() : undefined,
    trail: [
      { action: 'pending', by: req.user._id, byName: req.user.name, byRole: req.user.role },
      ...(shouldAutoApprove ? [{
        action: 'approved',
        by: req.user._id,
        byName: req.user.name,
        byRole: req.user.role,
        note: isStaffMeal ? 'Staff meal order auto-approved (no manual approval required)' : 'Direct order auto-approved'
      }] : [])
    ],
  });

  // Automatically deduct raw materials from Kitchen / Bar station stock when auto-approved
  if (shouldAutoApprove) {
    await applyConsumptionStock(record.items, false, req.user);
  }

  const populated = await Consumption.findById(record._id)
    .populate('items.product', 'name code uom')
    .populate('employee', 'firstName lastName department position dailyMealLimit mealLimits')
    .populate('performedBy approvedBy', 'name')
    .lean();

  invalidateDashboardCache();
  clearContextCache();
  tg.notifyConsumptionCreated(populated, req.user);
  if (shouldAutoApprove) {
    tg.notifyConsumptionApproved(populated, req.user);
  }
  // Personal notification sent privately to the employee who received this staff meal
  if (typeof tg.notifyPersonalStaffConsumption === 'function') {
    tg.notifyPersonalStaffConsumption(populated, req.user);
  }
  if (isStaffMeal && overLimitWarnings.length > 0) {
    const staffLabel = beneficiary || `${employeeDoc?.firstName || ''} ${employeeDoc?.lastName || ''}`.trim() || req.user?.name || 'Staff';
    const itemsText = (populated.items || []).map(i => `${i.product?.name || 'Item'} ×${i.quantity}`).join(', ');
    announceStaffOverLimit({
      staffName: staffLabel,
      department: department || employeeDoc?.department || '',
      actor: req.user,
      itemsSummary: itemsText,
      reason: overLimitWarnings.join(' | '),
      recordedOverLimit: true,
      voucherNo: populated.voucherNo,
      entityId: populated._id,
    });
  }
  notify.push({
    type: 'consumption',
    title: shouldAutoApprove ? 'Staff Meal Ordered & Approved' : 'New Consumption Record',
    message: `${req.user.name} ordered staff meal ${populated.voucherNo} — auto-approved, stock deducted`,
    icon: '🍽️',
    link: '/consumption',
    entityId: populated._id,
    voucherNo: populated.voucherNo,
    targetUserId: req.user._id,
    severity: shouldAutoApprove ? 'success' : 'info',
    userId: req.user._id,
  });
  res.status(201).json({
    ...populated,
    overLimitWarning: overLimitWarnings.length > 0 ? overLimitWarnings.join(' · ') : null,
  });
});

// ── PUT /api/consumption/:id ──────────────────────────────────────
const updateConsumption = asyncHandler(async (req, res) => {
  const record = await Consumption.findById(req.params.id);
  if (!record) { res.status(404); throw new Error('Record not found'); }
  if (record.status !== 'pending') {
    res.status(400); throw new Error('Only pending records can be edited');
  }

  const { category, date, beneficiary, pax, department, items, notes } = req.body;

  if (items && items.length) {
    let totalRecipeCost = 0;
    const resolvedItems = [];
    for (const item of items) {
      const product = await Product.findById(item.product)
        .populate('ingredients.material', 'name unit unitCost');
      if (!product) { res.status(404); throw new Error(`Product not found: ${item.product}`); }
      const recipeCost = (product.ingredients || []).reduce((s, ing) => {
        const baseQty = convertUnit(ing.quantity || 0, ing.unit || ing.material?.unit, ing.material?.unit);
        return s + (ing.material?.unitCost ?? 0) * baseQty;
      }, 0);
      const totalCost = recipeCost * Number(item.quantity);
      totalRecipeCost += totalCost;
      resolvedItems.push({ product: product._id, quantity: Number(item.quantity), recipeCost, totalCost });
    }
    record.items = resolvedItems;
    record.totalRecipeCost = totalRecipeCost;
  }

  if (category) record.category = category;
  if (date) record.date = new Date(date);
  if (beneficiary !== undefined) record.beneficiary = beneficiary;
  if (pax) record.pax = Number(pax);
  if (department !== undefined) record.department = department;
  if (notes !== undefined) record.notes = notes;

  await record.save();
  const populated = await Consumption.findById(record._id)
    .populate('items.product', 'name code uom')
    .populate('performedBy', 'name')
    .lean();

  invalidateDashboardCache();
  clearContextCache();
  res.json(populated);
});

// ── POST /api/consumption/:id/approve ────────────────────────────
const approveConsumption = asyncHandler(async (req, res) => {
  const { note = '' } = req.body;
  const record = await Consumption.findById(req.params.id);
  if (!record) { res.status(404); throw new Error('Record not found'); }
  if (record.status !== 'pending') {
    res.status(400); throw new Error(`Cannot approve a record in "${record.status}" status`);
  }

  // Deduct raw materials from stock
  await applyConsumptionStock(record.items, false, req.user);

  record.status = 'approved';
  record.approvedBy = req.user._id;
  record.approvedAt = new Date();
  record.trail.push({ action: 'approved', by: req.user._id, byName: req.user.name, byRole: req.user.role, note });
  await record.save();

  const populated = await Consumption.findById(record._id)
    .populate('items.product', 'name code uom')
    .populate('performedBy approvedBy', 'name')
    .lean();

  invalidateDashboardCache();
  clearContextCache();
  tg.notifyConsumptionApproved(populated, req.user);
  notify.push({
    type: 'consumption',
    title: 'Consumption Approved',
    message: `${req.user.name} approved ${populated.voucherNo} — stock deducted`,
    icon: '✅',
    link: '/consumption',
    entityId: populated._id,
    voucherNo: populated.voucherNo,
    targetUserId: populated.performedBy?._id || populated.performedBy || null,
    severity: 'success',
    userId: req.user._id,
  });
  res.json({ message: 'Consumption approved and stock deducted.', record: populated });
});

// ── POST /api/consumption/:id/void ───────────────────────────────
const voidConsumption = asyncHandler(async (req, res) => {
  if (!['admin', 'manager', 'dev'].includes(req.user?.role)) {
    res.status(403);
    throw new Error('Only Admin and Manager accounts are allowed to void consumption records.');
  }

  const { note = '', reason = '', password = '' } = req.body;
  const cleanReason = String(reason || note || '').trim();
  if (!cleanReason) {
    res.status(400);
    throw new Error('A void reason is required.');
  }
  if (!password) {
    res.status(400);
    throw new Error('Password confirmation is required to void this consumption.');
  }

  const authUser = await User.findById(req.user._id).select('+password');
  if (!authUser || !(await bcrypt.compare(String(password), authUser.password))) {
    res.status(401);
    throw new Error('Invalid password. Void authorization failed.');
  }

  const record = await Consumption.findById(req.params.id);
  if (!record) { res.status(404); throw new Error('Record not found'); }
  if (record.status === 'voided') { res.status(400); throw new Error('Already voided'); }

  // Reverse stock only if it was approved
  if (record.status === 'approved') {
    await applyConsumptionStock(record.items, true, req.user); // reverse = true
  }

  record.status = 'voided';
  record.trail.push({
    action: 'voided',
    by: req.user._id,
    byName: req.user.name,
    byRole: req.user.role,
    note: cleanReason,
  });
  await record.save();

  invalidateDashboardCache();
  clearContextCache();
  tg.notifyConsumptionVoided(record, req.user);
  notify.push({
    type: 'consumption',
    title: 'Consumption Voided',
    message: `${req.user.name} voided voucher ${record.voucherNo} (${cleanReason})`,
    icon: '🔴',
    link: '/consumption',
    entityId: record._id,
    voucherNo: record.voucherNo,
    targetUserId: record.performedBy || null,
    severity: 'warning',
    userId: req.user._id,
  });
  res.json({ message: 'Consumption voided.', record });
});

// ── DELETE /api/consumption/:id ───────────────────────────────────
const deleteConsumption = asyncHandler(async (req, res) => {
  const record = await Consumption.findById(req.params.id);
  if (!record) { res.status(404); throw new Error('Record not found'); }
  if (!['pending', 'voided'].includes(record.status)) {
    res.status(400); throw new Error('Only pending or voided records can be deleted');
  }
  record.deletedAt = new Date();
  record.deletedBy = req.user?.name || 'System';
  await record.save();
  tg.notifyConsumptionDeleted(record, req.user);
  notify.push({ type: 'consumption', title: 'Consumption Deleted', message: `${req.user.name} deleted voucher ${record.voucherNo}`, icon: '🗑️', link: '/consumption', severity: 'warning', userId: req.user._id });
  res.json({ message: 'Moved to recycle bin.' });
});

// ── GET /api/consumption/summary ─────────────────────────────────
// Monthly summary by category for reports/analytics
const getConsumptionSummary = asyncHandler(async (req, res) => {
  const { year, month } = req.query;
  const now = new Date();
  const y = Number(year || now.getFullYear());
  const m = Number(month || now.getMonth() + 1);

  const from = new Date(y, m - 1, 1);
  const to = new Date(y, m, 0, 23, 59, 59);

  const records = await Consumption.find({
    $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
    status: 'approved',
    date: { $gte: from, $lte: to },
  });

  const summary = {};
  for (const cat of CONSUMPTION_CATEGORIES) {
    const catRecords = records.filter(r => r.category === cat);
    summary[cat] = {
      label: CATEGORY_LABELS[cat],
      count: catRecords.length,
      pax: catRecords.reduce((s, r) => s + (r.pax || 0), 0),
      totalCost: catRecords.reduce((s, r) => s + (r.totalRecipeCost || 0), 0),
    };
  }

  res.json({
    year: y,
    month: m,
    totalCost: (records || []).reduce((s, r) => s + (r.totalRecipeCost || 0), 0),
    totalRecords: records.length,
    byCategory: summary,
  });
});

module.exports = {
  getConsumptions,
  getConsumptionById,
  createConsumption,
  updateConsumption,
  approveConsumption,
  voidConsumption,
  deleteConsumption,
  getConsumptionSummary,
};
