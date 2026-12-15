const asyncHandler = require('express-async-handler');
const path = require('path');
const XLSX = require('xlsx');
const Product = require('../models/Product');
const RawMaterial = require('../models/RawMaterial');
const Setting = require('../models/Setting');
const { invalidateDashboardCache } = require('./dashboardController');
const tg = require('../utils/telegramNotifier');
const { uploadBufferToGridFS, saveLocalCache } = require('../utils/gridfs');
const { generateAndSaveProductImage } = require('../utils/aiImageService');
const { logActivity } = require('../utils/activityLogger');
const { convertUnit } = require('../utils/unitConverter');
const { normalizeCode, compactCode, normalizeName, buildLookupMaps } = require('../utils/cnetMatcher');

// ── Pricing helper — applies settings-based adjustments to recipe cost ──
// Returns full cost breakdown:
//   adjustedMaterialCost  = raw material cost with price adjustment applied
//   withContingency       = + contingency %
//   totalCost             = + overhead %
//   suggestedSellingPrice = totalCost / (foodCostPercent / 100)
function calcRecipeCostBreakdown(ingredients, settings = {}) {
  const {
    contingencyPercent = 10,
    overheadPercent = 25,
    spiceCostPercent = 5,
    defaultFoodCostPercent = 30,
    rawMaterialPriceAdjustType = 'percent',
    rawMaterialPriceAdjustValue = 0,
  } = settings;

  let baseRawCost = 0;
  let adjustedRawCost = 0;

  // Step 1: ingredient line-item pricing with global adjustment support & unit conversion
  const enrichedIngredients = (ingredients || []).map((ing) => {
    const rawCost = Number(ing.material?.unitCost ?? 0);
    let effectiveCost = rawCost;
    if (rawMaterialPriceAdjustValue > 0) {
      if (rawMaterialPriceAdjustType === 'percent') {
        effectiveCost = rawCost * (1 + rawMaterialPriceAdjustValue / 100);
      } else {
        effectiveCost = rawCost + rawMaterialPriceAdjustValue;
      }
    }
    const qty = Number(ing.quantity || 0);
    const ingUnit = (ing.unit || ing.material?.unit || '').trim();
    const baseQty = convertUnit(qty, ingUnit, ing.material?.unit);
    const subtotal = effectiveCost * baseQty;
    baseRawCost += rawCost * baseQty;
    adjustedRawCost += subtotal;

    return {
      material: ing.material,
      quantity: qty,
      unit: ingUnit,
      baseQuantity: baseQty,
      baseUnitCost: Math.round(rawCost * 100) / 100,
      effectiveUnitCost: Math.round(effectiveCost * 100) / 100,
      subtotal: Math.round(subtotal * 100) / 100,
    };
  });

  const rawMaterialCost = adjustedRawCost;

  // Step 2: hotel & cafe culinary costing parameters (as per standard recipe cost sheet)
  const contingencyAmount = rawMaterialCost * (contingencyPercent / 100);
  const overheadAmount = rawMaterialCost * (overheadPercent / 100);
  const spiceAmount = rawMaterialCost * (spiceCostPercent / 100);
  const totalCost = rawMaterialCost + contingencyAmount + overheadAmount + spiceAmount;

  // Step 3: suggested selling price (back-calc from food cost %)
  const foodCostFraction = Math.max(defaultFoodCostPercent, 1) / 100;
  const suggestedSellingPrice = totalCost / foodCostFraction;

  return {
    rawMaterialCost: Math.round(rawMaterialCost * 100) / 100,
    baseMaterialCost: Math.round(baseRawCost * 100) / 100,
    contingencyPercent,
    contingencyAmount: Math.round(contingencyAmount * 100) / 100,
    overheadPercent,
    overheadAmount: Math.round(overheadAmount * 100) / 100,
    spiceCostPercent,
    spiceAmount: Math.round(spiceAmount * 100) / 100,
    totalCost: Math.round(totalCost * 100) / 100,
    suggestedSellingPrice: Math.round(suggestedSellingPrice * 100) / 100,
    // Selling prices at common food cost benchmarks
    sellingAt30pct: Math.round((totalCost / 0.30) * 100) / 100,
    sellingAt35pct: Math.round((totalCost / 0.35) * 100) / 100,
    sellingAt40pct: Math.round((totalCost / 0.40) * 100) / 100,
    sellingAt50pct: Math.round((totalCost / 0.50) * 100) / 100,
    ingredients: enrichedIngredients,
    // Settings used (for display in UI)
    settings: {
      contingencyPercent,
      overheadPercent,
      spiceCostPercent,
      defaultFoodCostPercent,
      rawMaterialPriceAdjustType,
      rawMaterialPriceAdjustValue,
    },
  };
}
// GET /api/products
const getProducts = asyncHandler(async (req, res) => {
  const { search, code, from, to, startDate, endDate, pos } = req.query;
  const filter = { isActive: true };
  const conditions = [];

  // Search across Product Name OR Product Code
  if (search && search.trim()) {
    const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    conditions.push({
      $or: [
        { name: { $regex: q, $options: 'i' } },
        { code: { $regex: q, $options: 'i' } },
      ],
    });
  }

  // Explicit Article Code filter
  if (code && code.trim()) {
    const c = code.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    conditions.push({
      code: { $regex: c, $options: 'i' },
    });
  }

  // Filter by Registered Date (createdAt or updatedAt)
  const fromDate = from || startDate;
  const toDate = to || endDate;
  if (fromDate || toDate) {
    const parseBoundary = (str, isEnd) => {
      const parts = String(str).trim().split(/[-/]/);
      if (parts.length === 3 && parts[0].length === 4) {
        const [y, m, d] = parts.map(Number);
        return isEnd ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d, 0, 0, 0, 0);
      }
      const d = new Date(str);
      if (isEnd) d.setHours(23, 59, 59, 999);
      else d.setHours(0, 0, 0, 0);
      return d;
    };

    const dateQuery = {};
    if (fromDate) {
      dateQuery.$gte = parseBoundary(fromDate, false);
    }
    if (toDate) {
      dateQuery.$lte = parseBoundary(toDate, true);
    }
    conditions.push({
      $or: [
        { createdAt: dateQuery },
        { updatedAt: dateQuery },
      ],
    });
  }

  if (conditions.length > 0) {
    filter.$and = conditions;
  }

  // Fast POS Mode: lightweight query, no deep populate/cost calculation needed for cashier terminal
  if (pos === 'true' || pos === '1') {
    const products = await Product.find(filter)
      .select('name code category parentCategory sellingPrice ingredients isActive uom imageUrl isAvailableOnMenu createdAt')
      .sort({ name: 1 })
      .lean();
    return res.json(products);
  }
  const [products, settings] = await Promise.all([
    Product.find(filter)
      .populate('ingredients.material', 'name code unit unitCost')
      .sort({ createdAt: -1 })
      .lean(),
    Setting.findOne().lean(),
  ]);

  const mapped = products.map((p) => {
    const breakdown = calcRecipeCostBreakdown(p.ingredients, settings || {});
    return {
      ...p,
      recipeCost: breakdown.rawMaterialCost, // backward-compatible: raw cost only
      costBreakdown: breakdown,              // full breakdown for UI
    };
  });

  res.json(mapped);
});

// GET /api/products/:id
const getProductById = asyncHandler(async (req, res) => {
  const [product, settings] = await Promise.all([
    Product.findById(req.params.id)
      .populate('ingredients.material', 'name unit unitCost'),
    Setting.findOne().lean(),
  ]);
  if (!product) { res.status(404); throw new Error('Product not found'); }
  const obj = product.toJSON();
  obj.costBreakdown = calcRecipeCostBreakdown(obj.ingredients, settings || {});
  res.json(obj);
});

// POST /api/products
const createProduct = asyncHandler(async (req, res) => {
  const { name, category, description, sellingPrice, ingredients, code, uom, parentCategory, imageUrl } = req.body;

  if (!name?.trim()) { res.status(400); throw new Error('Product / menu name is required.'); }
  const trimmedCode = (code || '').trim();
  if (!trimmedCode) {
    res.status(400);
    throw new Error('Product / menu code is required.');
  }
  if (sellingPrice !== undefined && Number(sellingPrice) < 0) {
    res.status(400);
    throw new Error('Selling price cannot be negative.');
  }

  const escapedCode = trimmedCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existing = await Product.findOne({
    code: { $regex: `^${escapedCode}$`, $options: 'i' },
    isActive: true,
  });
  if (existing) {
    res.status(400);
    throw new Error(`Product code "${trimmedCode}" is already used by "${existing.name}". Duplicate code is not allowed.`);
  }

  // Duplicate name check (case-insensitive)
  const existingName = await Product.findOne({
    name: { $regex: `^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    isActive: true,
  });
  if (existingName) {
    res.status(400);
    throw new Error(`A product named "${name.trim()}" already exists (Code: ${existingName.code || '—'}). Duplicate name is not allowed.`);
  }

  const hasRecipe = Array.isArray(ingredients) && ingredients.length > 0;
  const actorId = req.user?._id || null;
  const actorName = req.user?.name || 'System';
  const actorRole = req.user?.role || '';

  const product = await Product.create({
    code: trimmedCode,
    name: name.trim(),
    category,
    parentCategory,
    uom,
    description,
    sellingPrice,
    ingredients,
    imageUrl: imageUrl ? imageUrl.trim() : '',
    createdBy: actorId,
    createdByName: actorName,
    createdByRole: actorRole,
    registrationSource: 'manual',
    ...(hasRecipe ? {
      recipeAddedBy: actorId,
      recipeAddedByName: actorName,
      recipeAddedByRole: actorRole,
      recipeUpdatedAt: new Date(),
      recipeSource: 'manual',
    } : {}),
  });
  const populated = await product.populate('ingredients.material', 'name unit unitCost');
  tg.notifyProductCreated(populated, req.user);
  invalidateDashboardCache();

  try {
    logActivity(req, {
      action: 'CREATE_PRODUCT',
      module: 'Products',
      description: `Created menu product "${populated.name}" (${populated.category || 'General'}) — Price: ETB ${Number(populated.sellingPrice || 0).toFixed(2)}`,
      status: 'success',
      details: { id: populated._id, name: populated.name, code: populated.code, sellingPrice: populated.sellingPrice },
    });
  } catch (_) { }

  res.status(201).json(populated);
});


// PUT /api/products/:id
const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) { res.status(404); throw new Error('Product not found'); }

  const { name, category, description, sellingPrice, ingredients, code, uom, parentCategory, imageUrl } = req.body;

  // Code is mandatory & unique (case-insensitive)
  const trimmedCode = code !== undefined ? (code || '').trim() : (product.code || '').trim();
  if (!trimmedCode) {
    res.status(400);
    throw new Error('Product / menu code is required.');
  }
  const escapedCode = trimmedCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const conflict = await Product.findOne({
    _id: { $ne: product._id },
    code: { $regex: `^${escapedCode}$`, $options: 'i' },
    isActive: true,
  });
  if (conflict) {
    res.status(400);
    throw new Error(`Product code "${trimmedCode}" is already used by "${conflict.name}". Duplicate code is not allowed.`);
  }

  // Duplicate name check (case-insensitive)
  const trimmedName = name !== undefined ? (name || '').trim() : product.name.trim();
  if (!trimmedName) {
    res.status(400);
    throw new Error('Product name is required.');
  }
  const nameConflict = await Product.findOne({
    _id: { $ne: product._id },
    name: { $regex: `^${trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    isActive: true,
  });
  if (nameConflict) {
    res.status(400);
    throw new Error(`A product named "${trimmedName}" already exists. Duplicate name is not allowed.`);
  }

  // Track price & recipe changes before overwriting
  const oldPrice = product.sellingPrice;
  const oldIngCount = product.ingredients?.length || 0;
  const oldIngSig = JSON.stringify((product.ingredients || []).map(i => ({ m: String(i.material), q: Number(i.quantity), u: i.unit || '' })));

  if (trimmedCode !== null) product.code = trimmedCode;
  if (trimmedName) product.name = trimmedName;
  product.category = category ?? product.category;
  product.parentCategory = parentCategory ?? product.parentCategory;
  product.uom = uom ?? product.uom;
  product.description = description ?? product.description;
  product.sellingPrice = sellingPrice ?? product.sellingPrice;
  product.ingredients = ingredients ?? product.ingredients;
  if (imageUrl !== undefined) product.imageUrl = imageUrl ? imageUrl.trim() : '';

  // Record audit trail for updater & recipe author
  product.updatedBy = req.user?._id || null;
  product.updatedByName = req.user?.name || 'System';
  product.updatedByRole = req.user?.role || '';

  if (ingredients !== undefined) {
    const newIngSig = JSON.stringify((ingredients || []).map(i => ({ m: String(i.material?._id || i.material), q: Number(i.quantity), u: i.unit || '' })));
    if (ingredients.length > 0 && (newIngSig !== oldIngSig || !product.recipeAddedByName)) {
      product.recipeAddedBy = req.user?._id || null;
      product.recipeAddedByName = req.user?.name || 'System';
      product.recipeAddedByRole = req.user?.role || '';
      product.recipeUpdatedAt = new Date();
      product.recipeSource = 'manual';
    }
  }

  const updated = await product.save();
  const populated = await updated.populate('ingredients.material', 'name unit unitCost');

  // Build diff for notification
  const changes = [];
  if (name !== undefined && name !== populated.name) changes.push({ label: 'Name', from: product.name, to: name });
  if (category !== undefined && category !== populated.category) changes.push({ label: 'Category', from: product.category, to: category });
  if (sellingPrice !== undefined && Number(sellingPrice) !== Number(oldPrice))
    changes.push({ label: 'Selling Price', from: `ETB ${Number(oldPrice).toFixed(2)}`, to: `ETB ${Number(sellingPrice).toFixed(2)}` });
  if (ingredients !== undefined && ingredients.length !== oldIngCount)
    changes.push({ label: 'Ingredients', from: `${oldIngCount} items`, to: `${ingredients.length} items` });

  tg.notifyProductUpdated(populated, req.user, changes);
  invalidateDashboardCache();

  try {
    const changeSummary = changes.length > 0 ? changes.map(c => `${c.label}: ${c.from} → ${c.to}`).join(', ') : 'Updated attributes';
    logActivity(req, {
      action: 'UPDATE_PRODUCT',
      module: 'Products',
      description: `Updated menu product "${populated.name}": ${changeSummary}`,
      status: 'success',
      details: { id: populated._id, name: populated.name, changes },
    });
  } catch (_) { }

  res.json(populated);
});

// DELETE /api/products/:id  (soft delete → recycle bin)
const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) { res.status(404); throw new Error('Product not found'); }
  product.isActive = false;
  product.deletedAt = new Date();
  product.deletedBy = req.user?.name || 'System';
  product.deletedFrom = 'products';
  await product.save();
  tg.notifyProductDeleted(product, req.user);
  invalidateDashboardCache();

  try {
    logActivity(req, {
      action: 'DELETE_PRODUCT',
      module: 'Products',
      description: `Moved menu product "${product.name}" to recycle bin`,
      status: 'warning',
      details: { id: product._id, name: product.name },
    });
  } catch (_) { }

  res.json({ message: 'Product moved to recycle bin.' });
});

// DELETE /api/products/bulk  (bulk soft delete)
const bulkDeleteProducts = asyncHandler(async (req, res) => {
  const { ids } = req.body;
  if (!ids || !ids.length) { res.status(400); throw new Error('No ids provided'); }
  await Product.updateMany(
    { _id: { $in: ids } },
    { isActive: false, deletedAt: new Date(), deletedBy: req.user?.name || 'System', deletedFrom: 'products' }
  );
  invalidateDashboardCache();
  res.json({ message: `${ids.length} product(s) moved to recycle bin.` });
});

// POST /api/products/:id/restore
const restoreProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) { res.status(404); throw new Error('Product not found'); }
  product.isActive = true;
  product.deletedAt = null;
  product.deletedBy = null;
  product.deletedFrom = null;
  await product.save();
  invalidateDashboardCache();
  res.json({ message: 'Product restored.', product });
});

// DELETE /api/products/:id/permanent
const permanentDeleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) { res.status(404); throw new Error('Product not found'); }
  await product.deleteOne();
  invalidateDashboardCache();
  res.json({ message: 'Product permanently deleted.' });
});


// GET /api/products/export/excel
// Exports in the Baba Roti  Caféformat:
// Code | Name | UOM | Child Category | Parent Category | Default Value | Default Tax | Created On | State
const exportProductsExcel = asyncHandler(async (req, res) => {
  const products = await Product.find({ isActive: true })
    .populate('ingredients.material', 'name code unit unitCost')
    .sort({ createdAt: 1 });

  const rows = products.map((p, i) => {
    const ings = Array.isArray(p.ingredients) ? p.ingredients : [];
    const recipeNames = ings
      .map((ing) => `${ing.material?.name || 'Unknown'} (${ing.quantity ?? 0} ${ing.unit || ing.material?.unit || ''})`.trim())
      .join(', ');
    const recipeCodes = ings
      .map((ing) => ing.material?.code || '—')
      .join(', ');
    return {
      'Code': p.code || `P-${String(i + 1).padStart(4, '0')}`,
      'Name': p.name,
      'UOM': p.uom || 'Pcs',
      'Child Category': p.category || '',
      'Parent Category': p.parentCategory || 'FOOD',
      'Default Value': p.sellingPrice ?? 0,
      'Default Tax': 1,
      'Ingredients Count': ings.length,
      'Recipe Ingredient Codes': recipeCodes || '—',
      'Recipe (Name & Qty)': recipeNames || '—',
      'Created On': p.createdAt ? new Date(p.createdAt).toISOString() : '',
      'State': p.isActive ? 'Active' : 'Inactive',
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [12, 30, 6, 18, 16, 14, 12, 16, 28, 45, 22, 8].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', 'attachment; filename="products.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// POST /api/products/import/excel
// Accepts Baba Roti export format AND CNET Excel format:
// Code / Article Code | Name / Article Name | UOM / Unit | Child Category / Category | Parent Category | Default Value / Selling Price / Avg Amount | Description
const importProductsExcel = asyncHandler(async (req, res) => {
  if (!req.file) { res.status(400); throw new Error('No file uploaded'); }

  const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  let rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

  const pickCell = (row, candidates) => {
    const keys = Object.keys(row || {});
    for (const c of candidates) {
      const cleanC = c.toLowerCase().replace(/[^a-z0-9]/g, '');
      const k = keys.find((key) => String(key).toLowerCase().replace(/[^a-z0-9]/g, '') === cleanC);
      if (k !== undefined && row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
        return { value: row[k], present: true };
      }
    }
    const anyHeader = keys.some((key) => {
      const cleanKey = String(key).toLowerCase().replace(/[^a-z0-9]/g, '');
      return candidates.some((c) => c.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanKey);
    });
    return { value: '', present: anyHeader };
  };

  const nameKeys = ['Name', 'Article Name', 'Product Name', 'Item Name', 'Description'];
  const codeKeys = ['Code', 'Article Code', 'Item Code', 'Product Code', 'SKU', 'PLU'];
  const uomKeys = ['UOM', 'Unit', 'Base Unit', 'Unit of Measure', 'Measure'];
  const catKeys = ['Child Category', 'Category', 'Article Group', 'Sub Category', 'Group'];
  const parentCatKeys = ['Parent Category', 'Department', 'Main Category', 'Parent Group'];
  const priceKeys = ['Default Value', 'Selling Price', 'Avg Amount', 'Unit Price', 'Sales Price', 'Price', 'Rate'];
  const descKeys = ['Description', 'Notes'];

  // Scan top 15 rows if CNET report has title/banner rows before the actual header row
  const firstHasName = rows.some((r) => pickCell(r, nameKeys).value);
  if (!firstHasName && ws) {
    const rawGrid = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    let headerIdx = -1;
    for (let i = 0; i < Math.min(rawGrid.length, 15); i++) {
      const r = rawGrid[i];
      if (Array.isArray(r) && r.some((cell) => /article.?name|article.?code|product.?name|\bname\b/i.test(String(cell || '')))) {
        headerIdx = i;
        break;
      }
    }
    if (headerIdx !== -1 && headerIdx < rawGrid.length - 1) {
      const headers = rawGrid[headerIdx].map((h) => String(h || '').trim());
      rows = rawGrid.slice(headerIdx + 1).map((r) => {
        const obj = {};
        headers.forEach((h, idx) => { if (h) obj[h] = r[idx] ?? ''; });
        return obj;
      });
    }
  }

  // Pre-filter valid rows — skip empty names, category/subtotal rows, and header repeats
  const validRows = rows.filter((row) => {
    const name = String(pickCell(row, nameKeys).value || '').trim();
    const codeRaw = String(pickCell(row, codeKeys).value || '').trim();
    if (!name) return false;
    if (/^(count:|sub[\s-]?total|grand[\s-]?total|total[\s-]?tax|add[\s-]?charge|discount|erp\s|page\s)/i.test(name)) return false;
    if (/^(name|article name|product name)$/i.test(name)) return false;
    // In CNET sheets that have an Article Code column, skip category sub-header rows with blank/dash codes
    const hasCodeCol = Object.keys(row).some((k) => /article.?code/i.test(k));
    if (hasCodeCol && (!codeRaw || /^[-–—]+$/.test(codeRaw))) return false;
    return true;
  });

  const total = validRows.length;
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const errors = [];

  // Use SSE (Server-Sent Events) to stream progress back to client
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  send({ type: 'start', total });

  // Pre-load all products so matching by Code & Name never creates duplicates or drifts
  const allProducts = await Product.find({}).lean();
  const productMaps = buildLookupMaps(allProducts);
  const processedIds = new Set();

  for (let i = 0; i < validRows.length; i++) {
    const row = validRows[i];

    const name = String(pickCell(row, nameKeys).value || '').trim().replace(/\s+/g, ' ');
    const rawCodeVal = String(pickCell(row, codeKeys).value || '').trim();
    const code = /^[-–—]+$/.test(rawCodeVal) ? '' : rawCodeVal.replace(/-+$/, '').trim();

    const uomCell = pickCell(row, uomKeys);
    const catCell = pickCell(row, catKeys);
    const parentCell = pickCell(row, parentCatKeys);
    const priceCell = pickCell(row, priceKeys);
    const descCell = pickCell(row, descKeys);
    const createdOnCell = pickCell(row, ['Created On', 'CreatedOn', 'Created At', 'Date']);

    const parsedPrice = Number(String(priceCell.value ?? '').replace(/,/g, '').trim());
    const hasValidPrice = priceCell.present && String(priceCell.value ?? '').trim() !== '' && !isNaN(parsedPrice);
    const parsedCreatedOn = createdOnCell.present && String(createdOnCell.value || '').trim()
      ? new Date(String(createdOnCell.value).trim())
      : null;
    const validCreatedAt = parsedCreatedOn && !isNaN(parsedCreatedOn.getTime()) ? parsedCreatedOn : null;

    try {
      // In CNET/Excel catalogs, Code (PLU/SKU) is the primary unique key:
      // 1) If Code is present, match strictly by normalized Code first.
      // 2) Only fall back to Name match when incoming row has NO Code OR the name-matched DB record has NO Code.
      const normC = normalizeCode(code);
      const compC = compactCode(code);
      const normN = normalizeName(name);
      const codeMatch = (normC ? productMaps.byCode.get(normC) : null) ||
        (compC ? productMaps.byCompactCode.get(compC) : null) ||
        null;
      const nameMatch = normN ? (productMaps.byName.get(normN) || null) : null;

      let matchedDoc = codeMatch;
      if (!matchedDoc && nameMatch && (!normC || !normalizeCode(nameMatch.code))) {
        matchedDoc = nameMatch;
      }
      let existing = matchedDoc ? await Product.findById(matchedDoc._id) : null;

      if (existing) {
        // Duplicate row inside the same Excel sheet — skip cleanly without creating a duplicate product
        if (processedIds.has(existing._id.toString())) {
          skipped++;
        } else {
          // Preserve existing code/name/uom/category/price if Excel didn't supply them
          existing.name = name || existing.name;
          if (code && (!existing.code || normalizeCode(existing.code) === normalizeCode(code))) {
            existing.code = code;
          }
          if (uomCell.present && String(uomCell.value).trim()) {
            existing.uom = String(uomCell.value).trim();
          }
          if (catCell.present && String(catCell.value).trim()) {
            existing.category = String(catCell.value).trim();
          }
          if (parentCell.present && String(parentCell.value).trim()) {
            existing.parentCategory = String(parentCell.value).trim();
          }
          if (hasValidPrice) {
            existing.sellingPrice = parsedPrice;
          }
          if (descCell.present && String(descCell.value).trim() && String(descCell.value).trim() !== name) {
            existing.description = String(descCell.value).trim();
          }
          existing.isActive = true;
          existing.deletedAt = null;
          existing.deletedBy = null;
          existing.deletedFrom = null;
          existing.updatedBy = req.user?._id || null;
          existing.updatedByName = req.user?.name || 'System';
          existing.updatedByRole = req.user?.role || '';
          if (!existing.registrationSource) existing.registrationSource = 'excel_import';
          await existing.save();
          processedIds.add(existing._id.toString());
          updated++;
        }
      } else {
        const created_ = await Product.create({
          name,
          code,
          uom: (uomCell.present && String(uomCell.value).trim()) ? String(uomCell.value).trim() : 'Pcs',
          category: (catCell.present && String(catCell.value).trim()) ? String(catCell.value).trim() : 'General',
          parentCategory: (parentCell.present && String(parentCell.value).trim()) ? String(parentCell.value).trim() : 'FOOD',
          sellingPrice: hasValidPrice ? parsedPrice : 0,
          description: (descCell.present && String(descCell.value).trim() && String(descCell.value).trim() !== name)
            ? String(descCell.value).trim()
            : '',
          ingredients: [],
          ...(validCreatedAt ? { createdAt: validCreatedAt } : {}),
          createdBy: req.user?._id || null,
          createdByName: req.user?.name || 'System',
          createdByRole: req.user?.role || '',
          registrationSource: 'excel_import',
        });
        const newNormC = normalizeCode(created_.code);
        const newCompC = compactCode(created_.code);
        const newNormN = normalizeName(created_.name);
        if (newNormC) productMaps.byCode.set(newNormC, created_);
        if (newCompC && !productMaps.byCompactCode.has(newCompC)) productMaps.byCompactCode.set(newCompC, created_);
        if (newNormN && !productMaps.byName.has(newNormN)) productMaps.byName.set(newNormN, created_);
        processedIds.add(created_._id.toString());
        created++;
      }
    } catch (err) {
      errors.push(`Row ${i + 1} "${name}": ${err.message}`);
      skipped++;
    }

    // Send progress every row
    send({
      type: 'progress',
      current: i + 1,
      total,
      percent: Math.round(((i + 1) / total) * 100),
      created,
      updated,
      skipped,
    });
  }

  invalidateDashboardCache();
  try {
    logActivity(req, {
      action: 'IMPORT_PRODUCTS_EXCEL',
      module: 'Products',
      description: `Imported products from Excel: ${created} created, ${updated} updated, ${skipped} skipped`,
      status: 'success',
      details: { created, updated, skipped, total },
    });
  } catch (_) { }
  send({ type: 'done', created, updated, skipped, errors, total });
  res.end();
});


// GET /api/products/export/recipe-template
// Downloads an Excel workbook pre-filled with all active products and their current recipes.
// Users edit this file and re-upload it to bulk-set ingredients.
// Format per row: Product Code | Product Name | Recip code | Ingredient Name | Quantity | Unit
const exportRecipeTemplate = asyncHandler(async (req, res) => {
  const products = await Product.find({ isActive: true })
    .populate('ingredients.material', 'name code unit')
    .sort({ name: 1 });

  const rows = [];

  for (const p of products) {
    if (p.ingredients && p.ingredients.length > 0) {
      for (const ing of p.ingredients) {
        rows.push({
          'Product Code': p.code || '',
          'Product Name': p.name,
          'Recip code': ing.material?.code || '',
          'Ingredient Name': ing.material?.name || '',
          'Quantity': ing.quantity,
          'Unit': ing.unit || ing.material?.unit || '',
        });
      }
    } else {
      // Include products with no recipe so user can easily add one
      rows.push({
        'Product Code': p.code || '',
        'Product Name': p.name,
        'Recip code': '',
        'Ingredient Name': '',
        'Quantity': '',
        'Unit': '',
      });
    }
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);

  // Column widths
  ws['!cols'] = [14, 28, 16, 26, 10, 10].map((w) => ({ wch: w }));

  // Add a bright-yellow Instructions sheet so users know the format
  const instructions = [
    { 'HOW TO USE THIS TEMPLATE': '1. Do NOT rename or reorder columns.' },
    { 'HOW TO USE THIS TEMPLATE': '2. "Product Code" OR "Product Name" must match an existing product.' },
    { 'HOW TO USE THIS TEMPLATE': '3. "Ingredient Name" must exactly match a Raw Material name in the system.' },
    { 'HOW TO USE THIS TEMPLATE': '4. "Quantity" is the amount of the ingredient per 1 unit of the product.' },
    { 'HOW TO USE THIS TEMPLATE': '5. "Unit" is informational — the system reads the unit from the raw material.' },
    { 'HOW TO USE THIS TEMPLATE': '6. To REPLACE a product\'s entire recipe: list all ingredients in consecutive rows.' },
    { 'HOW TO USE THIS TEMPLATE': '7. Leave "Ingredient Name" blank to clear / skip that product\'s recipe.' },
    { 'HOW TO USE THIS TEMPLATE': '8. Save as .xlsx and use the "Import Recipes" button in the Products page.' },
  ];
  const wsInfo = XLSX.utils.json_to_sheet(instructions);
  wsInfo['!cols'] = [{ wch: 90 }];

  XLSX.utils.book_append_sheet(wb, ws, 'Recipes');
  XLSX.utils.book_append_sheet(wb, wsInfo, 'Instructions');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="recipe_template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});


// POST /api/products/import/recipes
// Accepts the recipe template Excel file and bulk-updates product ingredients.
// Rows are grouped by Product Code / Name; all rows for the same product
// collectively REPLACE that product's entire ingredient list.
const importRecipesExcel = asyncHandler(async (req, res) => {
  if (!req.file) { res.status(400); throw new Error('No file uploaded'); }

  const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]]; // always read first sheet
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

  // Filter out blank / header rows
  const validRows = rows.filter((r) => {
    const name = String(r['Product Name'] || '').trim();
    const code = String(r['Product Code'] || '').trim();
    return name || code;
  });

  const total = validRows.length;
  let updated = 0;
  let skipped = 0;
  const errors = [];

  // Stream progress via SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);
  send({ type: 'start', total });

  // Pre-load all active raw materials once (code & name → ObjectId map, case-insensitive)
  const allMaterials = await RawMaterial.find({ isActive: { $ne: false } }).select('name code unit').lean();
  const materialMap = new Map(allMaterials.map((m) => [m.name.trim().toLowerCase(), m]));
  const materialByCodeMap = new Map(
    allMaterials.filter((m) => m.code).map((m) => [String(m.code).trim().toLowerCase(), m])
  );

  // Group rows by product identifier (code takes precedence over name)
  // Map: productKey → { code, name, ingredientRows[] }
  const productGroups = new Map();
  for (const row of validRows) {
    const code = String(row['Product Code'] || '').trim();
    const name = String(row['Product Name'] || '').trim();
    const key = code || name.toLowerCase();
    if (!productGroups.has(key)) {
      productGroups.set(key, { code, name, rows: [] });
    }
    productGroups.get(key).rows.push(row);
  }

  let processed = 0;
  for (const [, group] of productGroups) {
    const { code, name, rows: groupRows } = group;

    try {
      // Resolve the product
      let product = null;
      if (code) {
        const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        product = await Product.findOne({ code: { $regex: `^${escaped}-?$`, $options: 'i' }, isActive: true });
      }
      if (!product && name) {
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        product = await Product.findOne({ name: { $regex: `^${escaped}$`, $options: 'i' }, isActive: true });
      }

      if (!product) {
        errors.push(`Product not found: "${code || name}" — skipped`);
        skipped += groupRows.length;
        processed += groupRows.length;
        send({ type: 'progress', current: processed, total, percent: Math.round((processed / total) * 100), updated, skipped });
        continue;
      }

      // Build ingredient array from all rows for this product
      const ingredients = [];
      for (const row of groupRows) {
        const ingCode = String(row['Recip code'] || row['Recipe Code'] || row['Ingredient Code'] || row['Material Code'] || '').trim();
        const ingName = String(row['Ingredient Name'] || '').trim();
        if (!ingCode && !ingName) continue; // blank ingredient = skip row (not an error)

        const qty = parseFloat(row['Quantity']);
        if (!qty || qty <= 0) {
          errors.push(`Row for "${product.name}" — ingredient "${ingCode || ingName}": invalid quantity "${row['Quantity']}"`);
          continue;
        }

        const mat = (ingCode && materialByCodeMap.get(ingCode.toLowerCase())) || (ingName && materialMap.get(ingName.toLowerCase()));
        if (!mat) {
          errors.push(`Row for "${product.name}" — raw material "${ingCode || ingName}" not found in system`);
          continue;
        }

        const rowUnit = String(row['Unit'] || '').trim() || mat.unit || '';

        // Avoid duplicate ingredients for the same material in the same product
        if (!ingredients.find((i) => i.material.toString() === mat._id.toString())) {
          ingredients.push({ material: mat._id, quantity: qty, ...(rowUnit ? { unit: rowUnit } : {}) });
        }
      }

      // Replace the product's ingredient list
      product.ingredients = ingredients;
      product.updatedBy = req.user?._id || null;
      product.updatedByName = req.user?.name || 'System';
      product.updatedByRole = req.user?.role || '';
      if (ingredients.length > 0) {
        product.recipeAddedBy = req.user?._id || null;
        product.recipeAddedByName = req.user?.name || 'System';
        product.recipeAddedByRole = req.user?.role || '';
        product.recipeUpdatedAt = new Date();
        product.recipeSource = 'excel_import';
      }
      await product.save();
      updated++;
    } catch (err) {
      errors.push(`"${code || name}": ${err.message}`);
      skipped++;
    }

    processed += groupRows.length;
    send({
      type: 'progress',
      current: processed,
      total,
      percent: Math.round((processed / total) * 100),
      updated,
      skipped,
    });
  }

  invalidateDashboardCache();
  try {
    logActivity(req, {
      action: 'IMPORT_RECIPES_EXCEL',
      module: 'Products',
      description: `Imported recipes from Excel: ${updated} product(s) updated, ${skipped} skipped`,
      status: 'success',
      details: { updated, skipped, total: productGroups.size },
    });
  } catch (_) { }
  send({ type: 'done', updated, skipped, errors, total: productGroups.size });
  res.end();
});

// @desc   Get public menu items for customer digital menu (no auth needed)
// @route  GET /api/products/public-menu
// @access Public
const getPublicMenu = asyncHandler(async (req, res) => {
  let [products, rawMaterials, settings] = await Promise.all([
    Product.find({
      isActive: true,
      $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
      isAvailableOnMenu: { $ne: false },
    })
      .select('name code category parentCategory sellingPrice description uom imageUrl isFeatured nameAmharic descriptionAmharic manualOutOfStock ingredients')
      .sort({ isFeatured: -1, category: 1, name: 1 })
      .lean(),
    RawMaterial.find({ isActive: true, deletedAt: null }).select('_id currentStock unit').lean(),
    Setting.findOne().lean(),
  ]);

  // If strict isActive filter yielded 0 products, fallback to any active products with isAvailableOnMenu !== false
  if (!products || products.length === 0) {
    products = await Product.find({
      isActive: true,
      isAvailableOnMenu: { $ne: false },
    })
      .select('name code category parentCategory sellingPrice description uom imageUrl isFeatured nameAmharic descriptionAmharic manualOutOfStock ingredients')
      .sort({ isFeatured: -1, category: 1, name: 1 })
      .lean();
  }

  // Final fallback: if isAvailableOnMenu filter yielded 0, load active products
  if (!products || products.length === 0) {
    products = await Product.find({ isActive: true })
      .select('name code category parentCategory sellingPrice description uom imageUrl isFeatured nameAmharic descriptionAmharic manualOutOfStock ingredients')
      .sort({ isFeatured: -1, category: 1, name: 1 })
      .lean();
  }

  const stockMap = new Map(rawMaterials.map((m) => [String(m._id), Number(m.currentStock || 0)]));

  // Determine real-time stock shortage for each product
  const enrichedProducts = products.map((p) => {
    let isOutOfStock = !!p.manualOutOfStock;
    let shortageIngredient = '';

    if (!isOutOfStock && p.ingredients && p.ingredients.length > 0) {
      for (const ing of p.ingredients) {
        const matId = String(ing.material?._id || ing.material);
        const available = stockMap.get(matId);
        if (available !== undefined && available <= 0) {
          isOutOfStock = true;
          shortageIngredient = 'Stock Depleted';
          break;
        }
      }
    }

    return {
      _id: p._id,
      name: p.name,
      nameAmharic: p.nameAmharic || '',
      code: p.code,
      category: p.category || 'General',
      parentCategory: p.parentCategory || 'FOOD',
      sellingPrice: p.sellingPrice || 0,
      description: p.description || '',
      descriptionAmharic: p.descriptionAmharic || '',
      uom: p.uom || 'Pcs',
      imageUrl: p.imageUrl || '',
      isFeatured: !!p.isFeatured,
      isOutOfStock,
      shortageIngredient,
    };
  });

  const categories = Array.from(new Set(enrichedProducts.map((p) => p.category || 'General')));

  res.json({
    success: true,
    isLicensed: settings?.licensedModules?.digitalMenu !== false,
    cafeName: (settings?.hotelName || 'Baba Roti').replace(/\s*caf[eé]?\b/gi, '').trim() || 'Baba Roti',
    tagline: 'Good Food • Good Mood',
    currency: settings?.currency || 'ETB',
    taxRate: Number(settings?.taxRate ?? 15),
    enableServiceCharge: !!settings?.enableServiceCharge,
    serviceChargeRate: Number(settings?.serviceChargeRate ?? 10),
    digitalMenuSettings: settings?.digitalMenuSettings || {},
    categories,
    products: enrichedProducts,
  });
});

// @desc   Update single product menu visibility / stock availability
// @route  PUT /api/products/:id/menu-visibility
// @access Private
const toggleMenuVisibility = asyncHandler(async (req, res) => {
  const { isAvailableOnMenu, manualOutOfStock, isFeatured } = req.body;
  const product = await Product.findById(req.params.id);
  if (!product) {
    res.status(404);
    throw new Error('Product not found');
  }

  if (isAvailableOnMenu !== undefined) product.isAvailableOnMenu = !!isAvailableOnMenu;
  if (manualOutOfStock !== undefined) product.manualOutOfStock = !!manualOutOfStock;
  if (isFeatured !== undefined) product.isFeatured = !!isFeatured;
  product.updatedBy = req.user?._id || null;
  product.updatedByName = req.user?.name || product.updatedByName;
  product.updatedByRole = req.user?.role || product.updatedByRole;

  await product.save();
  invalidateDashboardCache();
  res.json({ success: true, product, message: 'Menu display status updated.' });
});

// @desc   Bulk update all products menu visibility (turn all ON or all OFF)
// @route  POST /api/products/bulk-menu-visibility
// @access Private (Admin, Manager)
const bulkMenuVisibility = asyncHandler(async (req, res) => {
  const { isAvailableOnMenu } = req.body;
  await Product.updateMany(
    { isActive: true, deletedAt: null },
    { $set: { isAvailableOnMenu: !!isAvailableOnMenu } }
  );
  invalidateDashboardCache();
  res.json({
    success: true,
    message: `All food items ${isAvailableOnMenu ? 'displayed on' : 'hidden from'} Customer Digital Menu.`,
  });
});

// @desc   Generate AI-based food/beverage photo for product and save to GridFS
// @route  POST /api/products/:id/ai-image
// @access Private (Admin, Manager, Supervisor)
const generateProductAiImage = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    res.status(404);
    throw new Error('Product not found');
  }

  const { prompt } = req.body;
  const result = await generateAndSaveProductImage(product, prompt);

  product.imageUrl = result.imageUrl;
  product.updatedBy = req.user?._id || null;
  product.updatedByName = req.user?.name || product.updatedByName;
  product.updatedByRole = req.user?.role || product.updatedByRole;
  await product.save();
  invalidateDashboardCache();

  res.json({
    success: true,
    imageUrl: product.imageUrl,
    prompt: result.prompt,
    product,
    message: `AI image successfully generated and saved for "${product.name}".`,
  });
});

// @desc   Upload manual image file from computer for product and save to GridFS
// @route  POST /api/products/:id/image
// @access Private (Admin, Manager, Supervisor)
const uploadProductImageManual = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    res.status(404);
    throw new Error('Product not found');
  }

  if (!req.file || !req.file.buffer) {
    res.status(400);
    throw new Error('No image file uploaded');
  }

  // Validate mime type
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(req.file.mimetype)) {
    res.status(400);
    throw new Error('Invalid image format. Supported formats: JPG, PNG, WEBP, GIF');
  }

  const ext = path.extname(req.file.originalname) || '.jpg';
  const filename = `prod-manual-${product._id}-${Date.now()}${ext}`;

  // 1. Upload buffer directly to MongoDB Atlas GridFS
  await uploadBufferToGridFS(filename, req.file.buffer, req.file.mimetype, {
    productId: product._id,
    productName: product.name,
    originalName: req.file.originalname,
    source: 'manual-upload',
    createdAt: new Date(),
  });

  // 2. Save optional local cache copy
  saveLocalCache(filename, req.file.buffer);

  // 3. Update product imageUrl
  product.imageUrl = `/api/upload/${filename}`;
  product.updatedBy = req.user?._id || null;
  product.updatedByName = req.user?.name || product.updatedByName;
  product.updatedByRole = req.user?.role || product.updatedByRole;
  await product.save();
  invalidateDashboardCache();

  res.json({
    success: true,
    imageUrl: product.imageUrl,
    product,
    message: `Image for "${product.name}" uploaded successfully.`,
  });
});

// @desc   Bulk generate AI images for multiple or all products without images
// @route  POST /api/products/bulk-ai-images
// @access Private (Admin, Manager)
const bulkGenerateAiImages = asyncHandler(async (req, res) => {
  const { ids, overwrite = false, limit = 100 } = req.body;

  let query = { isActive: true, deletedAt: null };
  if (Array.isArray(ids) && ids.length > 0) {
    query._id = { $in: ids };
  } else if (!overwrite) {
    query.$or = [{ imageUrl: { $exists: false } }, { imageUrl: '' }, { imageUrl: null }];
  }

  const maxLimit = Math.min(Number(limit) || 100, 250);
  const productsToProcess = await Product.find(query).limit(maxLimit);
  if (productsToProcess.length === 0) {
    return res.json({
      success: true,
      total: 0,
      updated: 0,
      failed: 0,
      message: 'All matching products already have images.',
    });
  }

  let updatedCount = 0;
  let failedCount = 0;
  const results = [];

  for (const prod of productsToProcess) {
    try {
      const result = await generateAndSaveProductImage(prod);
      prod.imageUrl = result.imageUrl;
      prod.updatedBy = req.user?._id || null;
      prod.updatedByName = req.user?.name || prod.updatedByName;
      prod.updatedByRole = req.user?.role || prod.updatedByRole;
      await prod.save();
      updatedCount++;
      results.push({ id: prod._id, name: prod.name, imageUrl: result.imageUrl, status: 'success' });
      // Brief delay between requests
      await new Promise((r) => setTimeout(r, 120));
    } catch (err) {
      console.warn(`[Bulk AI Image] Failed for ${prod.name}:`, err.message);
      failedCount++;
      results.push({ id: prod._id, name: prod.name, error: err.message, status: 'failed' });
    }
  }

  invalidateDashboardCache();

  res.json({
    success: true,
    total: productsToProcess.length,
    updated: updatedCount,
    failed: failedCount,
    results,
    message: `Generated ${updatedCount} AI food images successfully (${failedCount} failed).`,
  });
});

// @desc   Remove image from product
// @route  DELETE /api/products/:id/image
// @access Private (Admin, Manager, Supervisor)
const deleteProductImage = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    res.status(404);
    throw new Error('Product not found');
  }

  product.imageUrl = '';
  product.updatedBy = req.user?._id || null;
  product.updatedByName = req.user?.name || product.updatedByName;
  product.updatedByRole = req.user?.role || product.updatedByRole;
  await product.save();
  invalidateDashboardCache();

  res.json({
    success: true,
    product,
    message: `Image for "${product.name}" removed.`,
  });
});

const bulkUpdateProducts = asyncHandler(async (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Please provide an array of menu items to update' });
  }

  let updatedCount = 0;
  const errors = [];

  for (const item of items) {
    if (!item._id) continue;
    try {
      const updateFields = {};
      if (item.code !== undefined) updateFields.code = String(item.code).trim();
      if (item.name !== undefined) updateFields.name = String(item.name).trim();
      if (item.category !== undefined) updateFields.category = String(item.category).trim();
      if (item.parentCategory !== undefined) updateFields.parentCategory = String(item.parentCategory).trim();
      if (item.sellingPrice !== undefined && item.sellingPrice !== '') {
        updateFields.sellingPrice = Math.max(0, Number(item.sellingPrice) || 0);
      }

      if (Object.keys(updateFields).length > 0) {
        const updated = await Product.findByIdAndUpdate(
          item._id,
          { $set: updateFields },
          { new: true, runValidators: true }
        );
        if (updated) updatedCount++;
      }
    } catch (err) {
      errors.push({ id: item._id, name: item.name, message: err.message });
    }
  }

  res.json({
    message: `Updated ${updatedCount} menu item(s)${errors.length ? `, ${errors.length} failed` : ''}`,
    updatedCount,
    errors,
  });
});

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  bulkDeleteProducts,
  bulkUpdateProducts,
  restoreProduct,
  permanentDeleteProduct,
  exportProductsExcel,
  importProductsExcel,
  exportRecipeTemplate,
  importRecipesExcel,
  getPublicMenu,
  toggleMenuVisibility,
  bulkMenuVisibility,
  generateProductAiImage,
  uploadProductImageManual,
  bulkGenerateAiImages,
  deleteProductImage,
};
