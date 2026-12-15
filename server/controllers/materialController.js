const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const XLSX = require('xlsx');
const RawMaterial = require('../models/RawMaterial');
const { invalidateDashboardCache } = require('./dashboardController');
const tg = require('../utils/telegramNotifier');
const { logActivity } = require('../utils/activityLogger');
const { normalizeCode, normalizeName, buildLookupMaps, matchCatalogItem } = require('../utils/cnetMatcher');

const getMaterials = asyncHandler(async (req, res) => {
  const { search, status } = req.query;
  const filter = { isActive: true };
  if (search && search.trim()) {
    const safeRegex = { $regex: search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    filter.$or = [
      { name: safeRegex },
      { code: safeRegex },
      { category: safeRegex },
    ];
  }

  let materials = await RawMaterial.find(filter).sort({ name: 1 }).lean();

  materials = materials.map((m) => ({
    ...m,
    status:
      m.currentStock <= 0
        ? 'out_of_stock'
        : m.currentStock <= m.reorderLevel
          ? 'low_stock'
          : 'in_stock',
  }));

  if (status) {
    materials = materials.filter((m) => m.status === status);
  }

  res.json(materials);
});

const getMaterialById = asyncHandler(async (req, res) => {
  const material = await RawMaterial.findById(req.params.id);
  if (!material) {
    res.status(404);
    throw new Error('Raw material not found');
  }
  res.json(material);
});

const createMaterial = asyncHandler(async (req, res) => {
  const { name, unit, unitCost, code } = req.body;
  const trimmedName = (name || '').trim();
  const trimmedCode = (code || '').trim();
  if (!trimmedCode) {
    res.status(400);
    throw new Error('Item / material code is required.');
  }
  if (!trimmedName) {
    res.status(400);
    throw new Error('Material name is required.');
  }
  if (!unit || !unit.trim()) {
    res.status(400);
    throw new Error('Unit of measurement is required.');
  }
  if (unitCost !== undefined && Number(unitCost) < 0) {
    res.status(400);
    throw new Error('Unit cost cannot be negative.');
  }

  const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dupCode = await RawMaterial.findOne({
    deletedAt: null,
    isActive: { $ne: false },
    code: { $regex: `^${escapeRegex(trimmedCode)}$`, $options: 'i' },
  }).lean();
  if (dupCode) {
    res.status(400);
    throw new Error(`Item code "${trimmedCode}" is already used by "${dupCode.name}". Duplicate code is not allowed.`);
  }

  const dupName = await RawMaterial.findOne({
    deletedAt: null,
    isActive: { $ne: false },
    name: { $regex: `^${escapeRegex(trimmedName)}$`, $options: 'i' },
  }).lean();
  if (dupName) {
    res.status(400);
    throw new Error(`An item named "${trimmedName}" already exists (Code: ${dupName.code || '—'}). Duplicate name is not allowed.`);
  }

  const payload = { ...req.body, code: trimmedCode, name: trimmedName };
  let main = payload.mainStoreStock !== undefined ? Number(payload.mainStoreStock) : undefined;
  let kitchen = payload.kitchenStock !== undefined ? Number(payload.kitchenStock) : 0;
  let bar = payload.barStock !== undefined ? Number(payload.barStock) : 0;
  const loc = String(payload.storeLocation || '').toLowerCase();

  // If registering directly into Kitchen or Bar via storeLocation:
  if (main === undefined && payload.currentStock !== undefined) {
    const total = Number(payload.currentStock) || 0;
    if (loc.includes('kitchen') && !loc.includes('main')) {
      kitchen = total;
      main = 0;
      bar = 0;
    } else if (loc.includes('bar') && !loc.includes('main')) {
      bar = total;
      main = 0;
      kitchen = 0;
    } else {
      main = total;
      kitchen = 0;
      bar = 0;
    }
  } else if (main !== undefined) {
    payload.mainStoreStock = main;
    payload.kitchenStock = kitchen;
    payload.barStock = bar;
    payload.currentStock = main + kitchen + bar;
  } else {
    payload.mainStoreStock = 0;
    payload.kitchenStock = kitchen;
    payload.barStock = bar;
    payload.currentStock = kitchen + bar;
  }

  payload.createdBy = req.user?._id || null;
  payload.createdByName = req.user?.name || 'System';
  payload.createdByRole = req.user?.role || '';
  payload.registrationSource = 'manual';

  const material = await RawMaterial.create(payload);
  tg.notifyMaterialCreated(material, req.user);
  invalidateDashboardCache();

  try {
    logActivity(req, {
      action: 'CREATE_MATERIAL',
      module: 'RawMaterials',
      description: `Created new raw material "${material.name}" (${material.category || 'General'}) — Cost: ETB ${Number(material.unitCost || 0).toFixed(2)}/${material.unit}`,
      status: 'success',
      details: { id: material._id, name: material.name, unit: material.unit, unitCost: material.unitCost, category: material.category },
    });
  } catch (_) { }

  res.status(201).json(material);
});

const updateMaterial = asyncHandler(async (req, res) => {
  // Fetch old values BEFORE update so we can diff them
  const before = await RawMaterial.findById(req.params.id).lean();
  if (!before) { res.status(404); throw new Error('Raw material not found'); }

  const payload = { ...req.body };
  const isFullMetaEdit = payload.name !== undefined || payload.code !== undefined;
  const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  if (payload.code !== undefined) {
    const trimmedCode = String(payload.code || '').trim();
    if (!trimmedCode) {
      res.status(400);
      throw new Error('Item / material code is required.');
    }
    const dupCode = await RawMaterial.findOne({
      _id: { $ne: req.params.id },
      deletedAt: null,
      isActive: { $ne: false },
      code: { $regex: `^${escapeRegex(trimmedCode)}$`, $options: 'i' },
    }).lean();
    if (dupCode) {
      res.status(400);
      throw new Error(`Item code "${trimmedCode}" is already used by "${dupCode.name}". Duplicate code is not allowed.`);
    }
    payload.code = trimmedCode;
  } else if (isFullMetaEdit && !String(before.code || '').trim()) {
    res.status(400);
    throw new Error('Item / material code is required.');
  }

  if (payload.name !== undefined) {
    const trimmedName = String(payload.name || '').trim();
    if (!trimmedName) {
      res.status(400);
      throw new Error('Material name is required.');
    }
    const dupName = await RawMaterial.findOne({
      _id: { $ne: req.params.id },
      deletedAt: null,
      isActive: { $ne: false },
      name: { $regex: `^${escapeRegex(trimmedName)}$`, $options: 'i' },
    }).lean();
    if (dupName) {
      res.status(400);
      throw new Error(`An item named "${trimmedName}" already exists (Code: ${dupName.code || '—'}). Duplicate name is not allowed.`);
    }
    payload.name = trimmedName;
  }
  if (payload.mainStoreStock !== undefined || payload.kitchenStock !== undefined || payload.barStock !== undefined) {
    const main = Number(payload.mainStoreStock !== undefined ? payload.mainStoreStock : before.mainStoreStock ?? before.currentStock ?? 0);
    const kitchen = Number(payload.kitchenStock !== undefined ? payload.kitchenStock : before.kitchenStock ?? 0);
    const bar = Number(payload.barStock !== undefined ? payload.barStock : before.barStock ?? 0);
    payload.mainStoreStock = main;
    payload.kitchenStock = kitchen;
    payload.barStock = bar;
    payload.currentStock = main + kitchen + bar;
  } else if (payload.currentStock !== undefined) {
    const diff = Number(payload.currentStock) - Number(before.currentStock || 0);
    payload.mainStoreStock = Math.max(0, Number(before.mainStoreStock ?? before.currentStock ?? 0) + diff);
  }

  payload.updatedBy = req.user?._id || null;
  payload.updatedByName = req.user?.name || 'System';
  payload.updatedByRole = req.user?.role || '';

  const material = await RawMaterial.findByIdAndUpdate(req.params.id, payload, {
    new: true,
    runValidators: true,
  });

  // Build a human-readable diff of what actually changed
  const watchedFields = [
    { key: 'name', label: 'Name' },
    { key: 'category', label: 'Category' },
    { key: 'unit', label: 'Unit' },
    { key: 'unitCost', label: 'Unit Cost', format: v => `ETB ${Number(v).toFixed(2)}` },
    { key: 'mainStoreStock', label: 'Main Store Stock', format: (v, m) => `${v} ${m?.unit || ''}` },
    { key: 'kitchenStock', label: 'Kitchen Stock', format: (v, m) => `${v} ${m?.unit || ''}` },
    { key: 'barStock', label: 'Bar Stock', format: (v, m) => `${v} ${m?.unit || ''}` },
    { key: 'currentStock', label: 'Total Stock', format: (v, m) => `${v} ${m?.unit || ''}` },
    { key: 'reorderLevel', label: 'Reorder Level', format: (v, m) => `${v} ${m?.unit || ''}` },
    { key: 'storeLocation', label: 'Store Location' },
  ];

  const changes = watchedFields
    .filter(f => payload[f.key] !== undefined && String(before[f.key]) !== String(payload[f.key]))
    .map(f => ({
      label: f.label,
      from: f.format ? f.format(before[f.key], before) : String(before[f.key] ?? '—'),
      to: f.format ? f.format(payload[f.key], material) : String(payload[f.key]),
    }));

  tg.notifyMaterialUpdated(material, req.user, changes);
  invalidateDashboardCache();

  try {
    const changeSummary = changes.length > 0 ? changes.map(c => `${c.label}: ${c.from} → ${c.to}`).join(', ') : 'Updated attributes';
    logActivity(req, {
      action: 'UPDATE_MATERIAL',
      module: 'RawMaterials',
      description: `Updated raw material "${material.name}": ${changeSummary}`,
      status: 'success',
      details: { id: material._id, name: material.name, changes },
    });
  } catch (_) { }

  res.json(material);
});

const deleteMaterial = asyncHandler(async (req, res) => {
  const material = await RawMaterial.findById(req.params.id);
  if (!material) { res.status(404); throw new Error('Raw material not found'); }
  material.isActive = false;
  material.deletedAt = new Date();
  material.deletedBy = req.user?.name || 'System';
  material.deletedFrom = 'materials';
  await material.save();
  tg.notifyMaterialDeleted(material, req.user);
  invalidateDashboardCache();

  try {
    logActivity(req, {
      action: 'DELETE_MATERIAL',
      module: 'RawMaterials',
      description: `Moved raw material "${material.name}" to recycle bin`,
      status: 'warning',
      details: { id: material._id, name: material.name },
    });
  } catch (_) { }

  res.json({ message: 'Raw material moved to recycle bin.' });
});

const bulkDeleteMaterials = asyncHandler(async (req, res) => {
  const { ids } = req.body;
  if (!ids?.length) { res.status(400); throw new Error('No ids provided'); }
  await RawMaterial.updateMany(
    { _id: { $in: ids } },
    { isActive: false, deletedAt: new Date(), deletedBy: req.user?.name || 'System', deletedFrom: 'materials' }
  );
  tg.notifyBulkDeleted('Raw Materials', ids.length, req.user);
  invalidateDashboardCache();
  res.json({ message: `${ids.length} material(s) moved to recycle bin.` });
});

const restoreMaterial = asyncHandler(async (req, res) => {
  const material = await RawMaterial.findById(req.params.id);
  if (!material) { res.status(404); throw new Error('Raw material not found'); }
  material.isActive = true;
  material.deletedAt = null;
  material.deletedBy = null;
  material.deletedFrom = null;
  await material.save();
  invalidateDashboardCache();
  res.json({ message: 'Raw material restored.', material });
});

const permanentDeleteMaterial = asyncHandler(async (req, res) => {
  const material = await RawMaterial.findById(req.params.id);
  if (!material) { res.status(404); throw new Error('Raw material not found'); }
  await material.deleteOne();
  invalidateDashboardCache();
  res.json({ message: 'Raw material permanently deleted.' });
});


// Helper: find column value by checking candidate names (case-insensitive, unicode-safe, handles Amharic & English)
const getColValue = (row, candidates) => {
  if (!row || typeof row !== 'object') return undefined;
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const directMatch = keys.find(k => k.trim().toLowerCase() === candidate.toLowerCase());
    if (directMatch && row[directMatch] !== undefined && row[directMatch] !== null && String(row[directMatch]).trim() !== '') {
      return row[directMatch];
    }
  }
  // Normalize whitespace & punctuation while preserving all Unicode letters (including Amharic fidel)
  const normKeys = keys.map(k => ({
    raw: k,
    clean: k.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  }));
  for (const candidate of candidates) {
    const cleanCand = candidate.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (!cleanCand) continue;
    const match = normKeys.find(k => k.clean === cleanCand);
    if (match && row[match.raw] !== undefined && row[match.raw] !== null && String(row[match.raw]).trim() !== '') {
      return row[match.raw];
    }
  }
  return undefined;
};

// Helper: robust number parser supporting "10 kg", "ETB 1,500.00", "$50.25", etc.
const parseNumber = (val, fallback = 0) => {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return isNaN(val) ? fallback : val;
  const str = String(val).replace(/,/g, '').trim();
  const match = str.match(/-?\d+(?:\.\d+)?/);
  if (match) {
    const n = parseFloat(match[0]);
    return isNaN(n) ? fallback : n;
  }
  return fallback;
};

// Helper: extract unit from text like "10 Kilogram (kg)" or "25 kg"
const extractUnit = (val) => {
  if (!val) return '';
  const str = String(val).replace(/,/g, '').trim();
  const match = str.match(/^-?\d+(?:\.\d+)?\s*(.+)$/);
  return match && match[1] ? match[1].trim() : '';
};

// GET /api/materials/export/excel
const exportMaterialsExcel = asyncHandler(async (req, res) => {
  const materials = await RawMaterial.find({}).sort({ name: 1 });

  const rows = materials.map((m) => ({
    'Code': m.code || '',
    'Material Name': m.name,
    'Category': m.category || 'General',
    'Unit': m.unit || 'pcs',
    'Main Store': Number(m.mainStoreStock ?? m.currentStock ?? 0),
    'Kitchen': Number(m.kitchenStock || 0),
    'Bar': Number(m.barStock || 0),
    'Total Stock': Number(m.currentStock || 0),
    'Reorder Level': Number(m.reorderLevel || 10),
    'Unit Cost (ETB)': Number(m.unitCost || 0),
    'Store Location': m.storeLocation || 'Main Store',
    'Status': m.status,
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [12, 24, 16, 10, 14, 12, 12, 14, 14, 16, 16, 12].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, 'Raw Materials');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', 'attachment; filename="raw_materials.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// GET /api/materials/template/excel
const exportMaterialTemplate = asyncHandler(async (req, res) => {
  const rows = [
    {
      'Code': 'RM-0001',
      'Material Name': 'Special Bread Flour',
      'Category': 'Bakery & Grains',
      'Unit': 'kg',
      'Main Store': 40,
      'Kitchen': 10,
      'Bar': 0,
      'Total Stock': 50,
      'Reorder Level': 10,
      'Unit Cost (ETB)': 120.00,
      'Store Location': 'Dry Store Room A',
    },
    {
      'Code': 'RM-0002',
      'Material Name': 'Butter Unsalted',
      'Category': 'Dairy & Eggs',
      'Unit': 'kg',
      'Main Store': 15,
      'Kitchen': 5,
      'Bar': 0,
      'Total Stock': 20,
      'Reorder Level': 5,
      'Unit Cost (ETB)': 450.00,
      'Store Location': 'Cold Storage',
    },
    {
      'Code': 'RM-0003',
      'Material Name': 'Coffee Beans Arabica',
      'Category': 'Beverages',
      'Unit': 'kg',
      'Main Store': 10,
      'Kitchen': 0,
      'Bar': 5,
      'Total Stock': 15,
      'Reorder Level': 4,
      'Unit Cost (ETB)': 600.00,
      'Store Location': 'Baristas Cupboard',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [12, 26, 18, 10, 12, 12, 12, 14, 14, 16, 20].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, 'Materials Template');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', 'attachment; filename="baba_roti_materials_template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// POST /api/materials/import/excel
const importMaterialsExcel = asyncHandler(async (req, res) => {
  res.setHeader('X-Accel-Buffering', 'no');

  const isSSE = req.headers.accept?.includes('text/event-stream') || req.query.stream === 'true';
  let send = null;
  if (isSSE) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();
    send = (data) => {
      if (!res.writableEnded && res.writable) {
        try { res.write(`data: ${JSON.stringify(data)}\n\n`); } catch (_) { }
      }
    };
  }

  if (!req.file || !req.file.buffer) {
    const msg = 'No Excel file was uploaded. Please select a valid .xlsx or .xls file.';
    if (isSSE) {
      send({ type: 'error', message: msg });
      return res.end();
    }
    return res.status(400).json({ message: msg });
  }

  let wb;
  try {
    wb = XLSX.read(req.file.buffer, { type: 'buffer', cellFormula: false, cellHTML: false });
  } catch (err) {
    const msg = `Unable to read Excel file: ${err.message}`;
    if (isSSE) {
      send({ type: 'error', message: msg });
      return res.end();
    }
    return res.status(400).json({ message: msg });
  }

  let ws = null;
  let rows = [];

  // 1. Find the first non-empty worksheet
  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;
    const testRows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
    if (testRows && testRows.length > 0) {
      ws = sheet;
      rows = testRows;
      break;
    }
  }

  if (!ws || rows.length === 0) {
    const msg = 'The uploaded Excel file contains no data rows.';
    if (isSSE) {
      send({ type: 'error', message: msg });
      return res.end();
    }
    return res.status(400).json({ message: msg });
  }

  // 2. Comprehensive column headers (English, CNET & Amharic)
  const nameKeys = [
    'name', 'article name', 'material name', 'material', 'raw material', 'raw material name',
    'item name', 'item', 'ingredient', 'description', 'product', 'product name',
    'item description', 'materials', 'items', 'ingredients',
    'ዕቃ', 'የዕቃ ስም', 'ስም', 'የጥሬ ዕቃ ስም', 'የጥሬ ዕቃ'
  ];
  const codeKeys = [
    'code', 'article code', 'material code', 'raw material code', 'item code', 'rm code',
    'item no', 'item #', 'sku', 'plu', 'id', 'part number', 'code no',
    'መለያ', 'ኮድ', 'የዕቃ ኮድ'
  ];
  const categoryKeys = [
    'category', 'article group', 'material category', 'sub category', 'group', 'type', 'department', 'section', 'ምድብ'
  ];
  const stockKeys = [
    'current stock', 'total stock', 'in stock', 'stock', 'current qty', 'qty', 'quantity',
    'balance', 'available stock', 'on hand', 'inventory', 'count', 'መጠን', 'ብዛት', 'ያለ ክምችት'
  ];
  const mainStockKeys = [
    'main store', 'main store stock', 'main stock', 'warehouse stock', 'store stock', 'ዋና መጋዘን'
  ];
  const kitchenStockKeys = [
    'kitchen', 'kitchen stock', 'kitchen store', 'ክችን', 'ኩሽና'
  ];
  const barStockKeys = [
    'bar', 'bar stock', 'barista', 'bar store', 'ባር'
  ];
  const unitKeys = [
    'unit', 'uom', 'base unit', 'unit of measure', 'unit of measurement', 'measurement', 'measure', 'መለኪያ', 'መጠኛ'
  ];
  const reorderKeys = [
    'reorder level', 'reorder at', 'reorder point', 'reorder', 'min stock', 'minimum stock', 'min', 'safety stock', 'ዝቅተኛ'
  ];
  const costKeys = [
    'unit cost', 'unit cost (etb)', 'unit cost (birr)', 'avg cost', 'avg amount', 'default value',
    'cost', 'unit price', 'price', 'purchase cost', 'rate', 'buying price', 'ዋጋ', 'የአንዱ ዋጋ', 'ወጪ'
  ];
  const locationKeys = [
    'store location', 'location', 'store', 'warehouse', 'storage', 'room', 'መጋዘን'
  ];

  // 3. Scan first 15 rows if row 1 was a decorative banner or title
  let hasValidHeader = rows.some(r => getColValue(r, nameKeys) !== undefined);
  if (!hasValidHeader && ws) {
    const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const maxScan = Math.min(rawRows.length, 15);
    let headerIdx = -1;
    for (let i = 0; i < maxScan; i++) {
      const r = rawRows[i];
      if (Array.isArray(r) && r.some(cell => {
        const str = String(cell || '').trim();
        return /^(name|article\s*name|article\s*code|material|item|code|category|stock|ዕቃ|ስም|ኮድ|ዋጋ)/i.test(str);
      })) {
        headerIdx = i;
        break;
      }
    }

    if (headerIdx !== -1 && headerIdx < rawRows.length - 1) {
      const headers = rawRows[headerIdx].map(h => String(h || '').trim());
      rows = rawRows.slice(headerIdx + 1).map(r => {
        const obj = {};
        headers.forEach((h, idx) => { if (h) obj[h] = r[idx] ?? ''; });
        return obj;
      });
    }
  }

  // Pre-filter valid rows
  const validRows = [];
  for (const row of rows) {
    const rawName = getColValue(row, nameKeys);
    const name = String(rawName || '').trim();
    if (!name) continue;
    if (/^Count:/i.test(name) || /^Total/i.test(name) || /^Sum/i.test(name) || /^Grand/i.test(name)) continue;
    if (name.toLowerCase() === 'name' || name.toLowerCase() === 'material' || name === 'ስም' || name === 'የዕቃ ስም') continue;
    validRows.push({ ...row, _resolvedName: name });
  }

  const total = validRows.length;
  if (total === 0) {
    const sampleHeaders = rows.length > 0 ? Object.keys(rows[0]).join(', ') : 'No columns detected';
    const msg = `Could not find any items to import. Please ensure your Excel file has a column for Material Name (or Name, Item, ስም). Detected columns in your file: ${sampleHeaders}`;
    if (isSSE) {
      send({ type: 'error', message: msg });
      return res.end();
    }
    return res.status(400).json({ message: msg });
  }

  if (isSSE) {
    send({ type: 'start', total });
  }

  // 4. Pre-load all existing materials once into memory for instant O(1) normalized matching
  const allExisting = await RawMaterial.find({}, 'code name category unit unitCost reorderLevel storeLocation mainStoreStock kitchenStock barStock currentStock isActive deletedAt').lean();
  const materialMaps = buildLookupMaps(allExisting);
  const codeMap = materialMaps.byCode;

  let nextCodeNum = 1;
  for (const doc of allExisting) {
    const match = String(doc.code || '').match(/^RM-?(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num >= nextCodeNum) nextCodeNum = num + 1;
    }
  }

  const processedIds = new Set();
  const processedCodes = new Set();
  const bulkOps = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const errors = [];

  for (let i = 0; i < validRows.length; i++) {
    const row = validRows[i];
    try {
      const name = String(row._resolvedName || '').replace(/\s+/g, ' ').trim();
      const rawCode = getColValue(row, codeKeys);
      let code = String(rawCode || '').trim().replace(/-+$/, '');
      if (/^[-–—]+$/.test(code) || code.toLowerCase() === 'null') code = '';

      const rawCategory = getColValue(row, categoryKeys);
      const rawMainStock = getColValue(row, mainStockKeys);
      const rawKitchenStock = getColValue(row, kitchenStockKeys);
      const rawBarStock = getColValue(row, barStockKeys);
      const rawStock = getColValue(row, stockKeys);
      const rawReorder = getColValue(row, reorderKeys);
      const rawCost = getColValue(row, costKeys);
      const rawUnit = getColValue(row, unitKeys);
      const rawLocation = getColValue(row, locationKeys);

      const hasExplicitUnit = rawUnit !== undefined && String(rawUnit).trim() !== '';
      const extractedUnit = extractUnit(rawStock) || extractUnit(rawReorder);
      const unit = (hasExplicitUnit ? String(rawUnit).trim() : (extractedUnit || '')).trim();

      const parsedTotal = rawStock !== undefined ? parseNumber(rawStock, 0) : undefined;
      let mainStoreStock = rawMainStock !== undefined ? parseNumber(rawMainStock, 0) : undefined;
      let kitchenStock = rawKitchenStock !== undefined ? parseNumber(rawKitchenStock, 0) : undefined;
      let barStock = rawBarStock !== undefined ? parseNumber(rawBarStock, 0) : undefined;

      const matchRes = matchCatalogItem(materialMaps, { code, name });
      const matched = matchRes.item;

      if (matchRes.nameConflictItem) {
        skipped++;
        errors.push(`Row ${i + 1} "${name}" (${code}): ${matchRes.mismatchWarning} Skipped to prevent mismatch.`);
        continue;
      }

      if (matched) {
        if (processedIds.has(matched._id.toString())) {
          // Duplicate row in same Excel sheet — skip rather than creating a duplicate material
          skipped++;
        } else {
          const updateData = {
            name,
            isActive: true,
            deletedAt: null,
            deletedBy: null,
            deletedFrom: null,
            updatedBy: req.user?._id || null,
            updatedByName: req.user?.name || 'System',
            updatedByRole: req.user?.role || '',
          };
          if (code && (!matched.code || normalizeCode(matched.code) === normalizeCode(code))) {
            updateData.code = code;
          }
          if (rawCategory !== undefined && String(rawCategory).trim() !== '') {
            updateData.category = String(rawCategory).trim();
          }
          if (unit) {
            updateData.unit = unit;
          }
          if (rawLocation !== undefined && String(rawLocation).trim() !== '') {
            updateData.storeLocation = String(rawLocation).trim();
          }
          if (rawReorder !== undefined && String(rawReorder).trim() !== '') {
            updateData.reorderLevel = parseNumber(rawReorder, matched.reorderLevel ?? 10);
          }
          if (rawCost !== undefined && String(rawCost).trim() !== '') {
            updateData.unitCost = parseNumber(rawCost, matched.unitCost ?? 0);
          }

          // Update stock only if stock columns were supplied in the sheet
          if (mainStoreStock !== undefined || kitchenStock !== undefined || barStock !== undefined) {
            const mStock = mainStoreStock !== undefined ? mainStoreStock : Number(matched.mainStoreStock || 0);
            const kStock = kitchenStock !== undefined ? kitchenStock : Number(matched.kitchenStock || 0);
            const bStock = barStock !== undefined ? barStock : Number(matched.barStock || 0);
            updateData.mainStoreStock = mStock;
            updateData.kitchenStock = kStock;
            updateData.barStock = bStock;
            updateData.currentStock = mStock + kStock + bStock;
          } else if (parsedTotal !== undefined) {
            updateData.mainStoreStock = parsedTotal;
            updateData.currentStock = parsedTotal + Number(matched.kitchenStock || 0) + Number(matched.barStock || 0);
          }

          bulkOps.push({
            updateOne: {
              filter: { _id: matched._id },
              update: { $set: updateData },
            },
          });
          processedIds.add(matched._id.toString());
          updated++;
        }
      } else {
        let finalCode = code;
        if (!finalCode || processedCodes.has(normalizeCode(finalCode)) || codeMap.has(normalizeCode(finalCode))) {
          while (processedCodes.has(`rm-${String(nextCodeNum).padStart(4, '0')}`) || codeMap.has(`rm-${String(nextCodeNum).padStart(4, '0')}`)) {
            nextCodeNum++;
          }
          finalCode = `RM-${String(nextCodeNum++).padStart(4, '0')}`;
        }
        const mStock = mainStoreStock !== undefined ? mainStoreStock : (parsedTotal ?? 0);
        const kStock = kitchenStock ?? 0;
        const bStock = barStock ?? 0;
        const newDoc = {
          name,
          code: finalCode,
          category: (rawCategory !== undefined && String(rawCategory).trim()) ? String(rawCategory).trim() : 'General',
          unit: unit || 'pcs',
          mainStoreStock: mStock,
          kitchenStock: kStock,
          barStock: bStock,
          currentStock: (mainStoreStock !== undefined || kitchenStock !== undefined || barStock !== undefined)
            ? (mStock + kStock + bStock)
            : (parsedTotal ?? 0),
          reorderLevel: rawReorder !== undefined ? parseNumber(rawReorder, 10) : 10,
          unitCost: rawCost !== undefined ? parseNumber(rawCost, 0) : 0,
          storeLocation: (rawLocation !== undefined && String(rawLocation).trim()) ? String(rawLocation).trim() : 'Main Store',
          isActive: true,
          deletedAt: null,
          deletedBy: null,
          deletedFrom: null,
          createdBy: req.user?._id || null,
          createdByName: req.user?.name || 'System',
          createdByRole: req.user?.role || '',
          registrationSource: 'excel_import',
        };
        processedCodes.add(normalizeCode(finalCode));
        const newObj = { _id: new mongoose.Types.ObjectId(), ...newDoc };
        materialMaps.byCode.set(normalizeCode(finalCode), newObj);
        materialMaps.byName.set(normalizeName(name), newObj);
        processedIds.add(String(newObj._id));

        bulkOps.push({
          insertOne: {
            document: newDoc,
          },
        });
        created++;
      }
    } catch (rowErr) {
      skipped++;
      errors.push(`Row ${i + 1}: ${rowErr.message}`);
    }

    if (isSSE && ((i + 1) % 10 === 0 || i === total - 1)) {
      send({
        type: 'progress',
        percent: Math.round(((i + 1) / total) * 100),
        current: i + 1,
        total,
        created,
        updated,
        skipped,
      });
    }
  }

  // 5. Ultra-fast batch execution in MongoDB Atlas
  if (bulkOps.length > 0) {
    await RawMaterial.bulkWrite(bulkOps, { ordered: false });
  }

  invalidateDashboardCache();

  if (isSSE) {
    send({
      type: 'done',
      created,
      updated,
      skipped,
      total,
      errors: errors.slice(0, 10),
    });
    return res.end();
  }

  return res.json({
    success: true,
    message: `Import complete: ${created} created, ${updated} updated${skipped > 0 ? `, ${skipped} skipped` : ''} out of ${total} items.`,
    created,
    updated,
    skipped,
    total,
    errors: errors.slice(0, 5),
  });
});

const bulkUpdateMaterials = async (req, res, next) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Please provide an array of items to update' });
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
        if (item.unit !== undefined) updateFields.unit = String(item.unit).trim();
        if (item.unitCost !== undefined && item.unitCost !== '') updateFields.unitCost = Math.max(0, Number(item.unitCost) || 0);
        if (item.currentStock !== undefined && item.currentStock !== '') updateFields.currentStock = Math.max(0, Number(item.currentStock) || 0);
        if (item.reorderLevel !== undefined && item.reorderLevel !== '') updateFields.reorderLevel = Math.max(0, Number(item.reorderLevel) || 0);

        if (Object.keys(updateFields).length > 0) {
          const updated = await RawMaterial.findByIdAndUpdate(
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
      message: `Updated ${updatedCount} raw material(s)${errors.length ? `, ${errors.length} failed` : ''}`,
      updatedCount,
      errors,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMaterials,
  getMaterialById,
  createMaterial,
  updateMaterial,
  deleteMaterial,
  bulkDeleteMaterials,
  bulkUpdateMaterials,
  restoreMaterial,
  permanentDeleteMaterial,
  exportMaterialsExcel,
  exportMaterialTemplate,
  importMaterialsExcel,
};
