import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { Plus, Search, Pencil, Trash2, ChefHat, X, Upload, Download, Zap, Sparkles, Camera, Loader2, Image as ImageIcon, CheckCircle2, AlertCircle, AlertTriangle, Calendar, RotateCcw, Eye, Filter } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ExportDropdown from '../components/ui/ExportDropdown';
import Pagination from '../components/ui/Pagination';
import SearchableSelect from '../components/ui/SearchableSelect';
import UnitSelect from '../components/ui/UnitSelect';
import ProductImageModal from '../components/products/ProductImageModal';
import RecordAuditTrail from '../components/common/RecordAuditTrail';
import { buildConflictMap, findLiveConflicts } from '../utils/duplicateFlags';
import { RowWarningFlag, LiveConflictAlert } from '../components/common/DuplicateWarningBadge';
import { convertUnit, getConversionPreview } from '../utils/units';
import { getStoredCustomOptions, saveStoredCustomOption } from '../utils/customOptions';

const DEFAULT_CHILD_CATEGORIES = [
  'General',
  'Bakery & Pastry',
  'Hot Drink',
  'Soft drink',
  'Breakfast',
  'Lunch & Dinner',
  'Burger & Sandwich',
  'Juice',
  'Pasta',
  'Dessert',
];

const DEFAULT_PARENT_CATEGORIES = [
  'FOOD',
  'BEVERAGE',
  'JUICES',
  'CAKES',
  'PASTRY',
  'BREAKFAST',
  'DESSERT',
  'SNACKS',
  'HOT DRINKS',
  'SOFT DRINKS',
  'OTHER',
];

const DEFAULT_PRODUCT_DESCRIPTIONS = [
  'Freshly prepared Baba Roti signature menu item',
  'Freshly baked artisan pastry & bakery item',
  'Hot freshly brewed espresso & café beverage',
  'Chilled fresh-pressed natural fruit juice',
  'Nutritious freshly cooked breakfast specialty',
  'Savory chef-crafted lunch & dinner entrée',
  'Classic house burger & grilled sandwich',
  'Rich authentic Italian-style pasta dish',
];

const emptyForm = {
  code: '',
  name: '',
  category: 'General',
  parentCategory: 'FOOD',
  uom: 'Pcs',
  description: 'Freshly prepared Baba Roti signature menu item',
  sellingPrice: 0,
  imageUrl: '',
  ingredients: [],
};

const Products = () => {
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [search, setSearch] = useState('');
  const [codeFilter, setCodeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [datePreset, setDatePreset] = useState('all');
  const [loading, setLoading] = useState(false);
  const [recipeFilter, setRecipeFilter] = useState('all'); // 'all' | 'has_recipe' | 'no_recipe'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selected, setSelected] = useState(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkEditRows, setBulkEditRows] = useState([]);
  const [bulkEditSearch, setBulkEditSearch] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState('');

  const openBulkEdit = () => {
    setBulkEditRows(
      products.map((p) => ({
        _id: p._id,
        code: p.code || '',
        name: p.name || '',
        category: p.category || '',
        parentCategory: p.parentCategory || 'Kitchen',
        sellingPrice: p.sellingPrice ?? 0,
        dirty: false,
      }))
    );
    setBulkEditSearch('');
    setBulkEditOpen(true);
  };

  const updateBulkRow = (id, field, value) => {
    setBulkEditRows((prev) =>
      prev.map((row) => (row._id === id ? { ...row, [field]: value, dirty: true } : row))
    );
  };

  const handleBulkSave = async () => {
    const dirtyRows = bulkEditRows.filter((r) => r.dirty);
    if (dirtyRows.length === 0) {
      setBulkEditOpen(false);
      return;
    }
    setBulkSaving(true);
    try {
      const { data } = await api.put('/products/bulk-update', { items: dirtyRows });
      setBulkFeedback('');
      setBulkEditOpen(false);
      load();
    } catch (err) {
      setBulkFeedback(err.response?.data?.message || 'Bulk update failed');
    } finally {
      setBulkSaving(false);
    }
  };
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [isCustomParentCategory, setIsCustomParentCategory] = useState(false);
  const [isCustomUom, setIsCustomUom] = useState(false);
  const [isCustomDescription, setIsCustomDescription] = useState(false);
  const [customCategories, setCustomCategories] = useState(() => getStoredCustomOptions('baba_roti_custom_product_cats'));
  const [customParentCategories, setCustomParentCategories] = useState(() => getStoredCustomOptions('baba_roti_custom_parent_cats'));
  const [customUoms, setCustomUoms] = useState(() => getStoredCustomOptions('baba_roti_custom_product_uoms'));
  const [customDescriptions, setCustomDescriptions] = useState(() => getStoredCustomOptions('baba_roti_custom_product_descs'));
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importProgress, setImportProgress] = useState(null); // { percent, current, total, created, updated, skipped }
  const [recipeImportResult, setRecipeImportResult] = useState(null);
  const [recipeImportProgress, setRecipeImportProgress] = useState(null);
  const [imageModalProduct, setImageModalProduct] = useState(null);
  const [generatingAiRowId, setGeneratingAiRowId] = useState(null);
  const [bulkAiProgress, setBulkAiProgress] = useState(null);
  const [quickUploadProductId, setQuickUploadProductId] = useState(null);
  const [formAiGenerating, setFormAiGenerating] = useState(false);
  const importRef = useRef();
  const recipeImportRef = useRef();
  const quickUploadInputRef = useRef();
  const formImageInputRef = useRef();
  const { hasRole, can, canCrud } = useAuth();
  const canEdit = canCrud ? canCrud('products', 'edit') : (hasRole('admin', 'manager', 'operation_manager', 'executive_chef') || can('recordGoods'));
  const canDelete = canCrud ? canCrud('products', 'delete') : hasRole('admin');

  const applyDatePreset = (preset) => {
    setDatePreset(preset);
    const today = new Date();
    const formatYMD = (d) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === 'today') {
      const todayStr = formatYMD(today);
      setFromDate(todayStr);
      setToDate(todayStr);
    } else if (preset === 'yesterday') {
      const y = new Date(today);
      y.setDate(today.getDate() - 1);
      const yStr = formatYMD(y);
      setFromDate(yStr);
      setToDate(yStr);
    } else if (preset === 'this_week') {
      const w = new Date(today);
      w.setDate(today.getDate() - 6);
      setFromDate(formatYMD(w));
      setToDate(formatYMD(today));
    } else if (preset === 'this_month') {
      const m = new Date(today.getFullYear(), today.getMonth(), 1);
      setFromDate(formatYMD(m));
      setToDate(formatYMD(today));
    }
  };

  const handleRefresh = () => {
    setSearch('');
    setCodeFilter('');
    setFromDate('');
    setToDate('');
    setDatePreset('all');
    setRecipeFilter('all');
    setCategoryFilter('all');
  };

  const load = useCallback(() => {
    setLoading(true);
    const params = {};
    if (search.trim()) params.search = search.trim();
    if (codeFilter.trim()) params.code = codeFilter.trim();
    if (fromDate) params.from = fromDate;
    if (toDate) params.to = toDate;

    return api.get('/products', { params })
      .then((r) => {
        setProducts(Array.isArray(r.data) ? r.data : []);
        setSelected(new Set());
      })
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [search, codeFilter, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    api.get('/materials')
      .then((r) => setMaterials(Array.isArray(r.data) ? r.data : []))
      .catch(() => setMaterials([]));
  }, []);

  // Global counts for recipes across all products
  const globalRecipeCounts = useMemo(() => {
    let hasRecipe = 0;
    let noRecipe = 0;
    products.forEach((p) => {
      if (p.ingredients && p.ingredients.length > 0) {
        hasRecipe++;
      } else {
        noRecipe++;
      }
    });
    return {
      all: products.length,
      hasRecipe,
      noRecipe,
    };
  }, [products]);

  // Contextual counts (scoped to categoryFilter if selected)
  const recipeCounts = useMemo(() => {
    if (categoryFilter === 'all') return globalRecipeCounts;
    let hasRecipe = 0;
    let noRecipe = 0;
    let totalInCat = 0;
    products.forEach((p) => {
      if (p.category === categoryFilter) {
        totalInCat++;
        if (p.ingredients && p.ingredients.length > 0) {
          hasRecipe++;
        } else {
          noRecipe++;
        }
      }
    });
    return {
      all: totalInCat,
      hasRecipe,
      noRecipe,
    };
  }, [products, categoryFilter, globalRecipeCounts]);

  // Unique categories list with item counts
  const { uniqueCategories, categoryCountsMap } = useMemo(() => {
    const countsMap = {};
    const set = new Set();
    products.forEach((p) => {
      const cat = p.category && p.category.trim() ? p.category.trim() : 'General';
      set.add(cat);
      countsMap[cat] = (countsMap[cat] || 0) + 1;
    });
    return {
      uniqueCategories: Array.from(set).sort(),
      categoryCountsMap: countsMap,
    };
  }, [products]);

  // Duplicate / Missing Code conflict detection across catalog
  const productConflicts = useMemo(() => buildConflictMap(products), [products]);
  const liveProductConflicts = useMemo(
    () => (modalOpen ? findLiveConflicts(products, { code: form.code, name: form.name, excludeId: editing?._id }) : null),
    [modalOpen, products, form.code, form.name, editing]
  );

  // Filtered products by recipe status, warnings, and category
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (recipeFilter === 'warnings') {
        if (!productConflicts.byId.get(String(p._id))?.hasWarning) return false;
      } else {
        const hasRec = Boolean(p.ingredients && p.ingredients.length > 0);
        if (recipeFilter === 'has_recipe' && !hasRec) return false;
        if (recipeFilter === 'no_recipe' && hasRec) return false;
      }
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      return true;
    });
  }, [products, recipeFilter, categoryFilter, productConflicts]);

  // ── Selection helpers ──
  const allIds = filteredProducts.map((p) => p._id);
  const allChecked = allIds.length > 0 && allIds.every((id) => selected.has(id));
  const someChecked = allIds.some((id) => selected.has(id));

  const toggleAll = () => {
    if (allChecked) {
      setSelected(new Set());
    } else {
      setSelected(new Set(allIds));
    }
  };

  const toggleOne = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };


  // ── CRUD ──
  // Calculate next sequential product code respecting format (e.g. P-001 -> P-002, P-0001 -> P-0002)
  const getNextProductCode = () => {
    let maxNum = 0;
    let detectedPad = 4;
    products.forEach((p) => {
      const match = String(p.code || '').match(/^P-?(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) {
          maxNum = num;
          detectedPad = match[1].length;
        }
      }
    });
    const nextNum = maxNum + 1;
    const padLength = Math.max(detectedPad, 3);
    return `P-${String(nextNum).padStart(padLength, '0')}`;
  };

  const suggestedCategories = useMemo(() => {
    const fromProds = (products || []).map((p) => p.category).filter(Boolean);
    const combined = Array.from(new Set([...DEFAULT_CHILD_CATEGORIES, ...fromProds, ...customCategories]));
    if (form.category && !combined.includes(form.category)) {
      combined.push(form.category);
    }
    return combined;
  }, [products, customCategories, form.category]);

  const suggestedParentCategories = useMemo(() => {
    const fromProds = (products || []).map((p) => String(p.parentCategory || '').trim()).filter(Boolean);
    const combined = Array.from(new Set([...DEFAULT_PARENT_CATEGORIES, ...fromProds, ...customParentCategories]));
    if (form.parentCategory && !combined.includes(form.parentCategory)) {
      combined.push(form.parentCategory);
    }
    return combined;
  }, [products, customParentCategories, form.parentCategory]);

  const suggestedDescriptions = useMemo(() => {
    const fromProds = (products || []).map((p) => String(p.description || '').trim()).filter(Boolean);
    const combined = Array.from(new Set([...DEFAULT_PRODUCT_DESCRIPTIONS, ...customDescriptions, ...fromProds]));
    if (form.description && !combined.includes(form.description)) {
      combined.push(form.description);
    }
    return combined;
  }, [products, customDescriptions, form.description]);

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setIsCustomCategory(false);
    setIsCustomParentCategory(false);
    setIsCustomUom(false);
    setIsCustomDescription(false);
    const autoCode = getNextProductCode();
    setForm({
      ...emptyForm,
      code: autoCode,
      category: 'General',
      parentCategory: 'FOOD',
      description: DEFAULT_PRODUCT_DESCRIPTIONS[0],
      imageUrl: '',
    });
    setModalOpen(true);
  };

  // Re-generate or recalculate code
  const generateCode = () => {
    setForm(f => ({ ...f, code: getNextProductCode() }));
  };

  const openEdit = (p) => {
    setEditing(p);
    setIsCustomCategory(false);
    setIsCustomParentCategory(false);
    setIsCustomUom(false);
    setIsCustomDescription(false);
    setForm({
      code: p.code || '',
      name: p.name,
      category: p.category || 'General',
      parentCategory: p.parentCategory || 'FOOD',
      uom: p.uom || 'Pcs',
      description: p.description || DEFAULT_PRODUCT_DESCRIPTIONS[0],
      sellingPrice: p.sellingPrice ?? 0,
      imageUrl: p.imageUrl || '',
      ingredients: (p.ingredients || []).map((ing) => ({
        material: ing.material?._id ?? ing.material,
        materialName: ing.material?.name ?? '',
        unit: ing.unit || ing.material?.unit || '',
        quantity: ing.quantity,
      })),
    });
    setModalOpen(true);
  };

  const openDetail = (p) => { setSelectedProduct(p); setDetailOpen(true); };

  // ── Single Product AI Image Generation (1-Click) ──
  const handleQuickGenerateAi = async (p) => {
    try {
      setGeneratingAiRowId(p._id);
      const res = await api.post(`/products/${p._id}/ai-image`, {});
      if (res.data?.success) {
        setProducts((prev) =>
          prev.map((item) => (item._id === p._id ? { ...item, imageUrl: res.data.imageUrl } : item))
        );
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to generate AI image.');
    } finally {
      setGeneratingAiRowId(null);
    }
  };

  // ── Quick 1-Click Upload from Computer from Table Row ──
  const handleTriggerQuickUpload = (p) => {
    setQuickUploadProductId(p._id);
    if (quickUploadInputRef.current) {
      quickUploadInputRef.current.value = '';
      quickUploadInputRef.current.click();
    }
  };

  const handleQuickFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !quickUploadProductId) return;
    try {
      setGeneratingAiRowId(quickUploadProductId);
      const formData = new FormData();
      formData.append('image', file);
      const res = await api.post(`/products/${quickUploadProductId}/image`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success) {
        setProducts((prev) =>
          prev.map((item) =>
            item._id === quickUploadProductId ? { ...item, imageUrl: res.data.imageUrl } : item
          )
        );
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload image.');
    } finally {
      setGeneratingAiRowId(null);
      setQuickUploadProductId(null);
    }
  };

  // ── Form-level Manual Upload & AI Generation (in Add/Edit Modal) ──
  const handleFormImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setFormAiGenerating(true);
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.files?.[0]?.url) {
        setForm((f) => ({ ...f, imageUrl: res.data.files[0].url }));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload image.');
    } finally {
      setFormAiGenerating(false);
    }
  };

  const handleFormAiGenerate = async () => {
    if (!form.name?.trim()) {
      alert('Please enter a product name first so AI knows what food image to detect and create.');
      return;
    }
    try {
      setFormAiGenerating(true);
      if (editing?._id) {
        const res = await api.post(`/products/${editing._id}/ai-image`, {
          prompt: `Appetizing professional restaurant food photography of freshly prepared ${form.name} (${form.category || 'FOOD'}), beautifully plated on a rustic dining table, warm ambient café lighting, commercial culinary photo`,
        });
        if (res.data?.success) {
          setForm((f) => ({ ...f, imageUrl: res.data.imageUrl }));
          setProducts((prev) =>
            prev.map((item) => (item._id === editing._id ? { ...item, imageUrl: res.data.imageUrl } : item))
          );
        }
      } else {
        // Temporary mock preview or fallback for unsaved item
        const encoded = encodeURIComponent(`Delicious restaurant food photo of ${form.name}, food photography`);
        setForm((f) => ({ ...f, imageUrl: `https://image.pollinations.ai/prompt/${encoded}?width=600&height=600&nologo=true` }));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to generate AI image.');
    } finally {
      setFormAiGenerating(false);
    }
  };

  // ── Bulk AI Image Generator for all missing products ──
  const handleBulkAiImages = async () => {
    const missingProducts = products.filter((p) => !p.imageUrl);
    if (missingProducts.length === 0) {
      alert('All products already have photos!');
      return;
    }

    if (
      !confirm(
        `Detect food names and generate authentic AI dish photos for ${missingProducts.length} product(s) missing images?`
      )
    ) {
      return;
    }

    setBulkAiProgress({
      running: true,
      total: missingProducts.length,
      current: 0,
      updated: 0,
      failed: 0,
      percent: 15,
    });

    try {
      const res = await api.post('/products/bulk-ai-images', {
        ids: missingProducts.map((p) => p._id),
        limit: 250,
      });

      setBulkAiProgress({
        running: false,
        total: missingProducts.length,
        current: missingProducts.length,
        updated: res.data?.updated || 0,
        failed: res.data?.failed || 0,
        percent: 100,
        message: res.data?.message,
      });

      load();
    } catch (err) {
      setBulkAiProgress({
        running: false,
        error: err.response?.data?.message || 'Bulk AI image generation failed.',
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(''); setSaving(true);

    // Client-side mandatory code & duplicate code check
    const rawCode = (form.code || '').trim();
    if (!rawCode) {
      setFormError('Product / Menu Code is required.');
      setSaving(false);
      return;
    }
    const trimCode = rawCode.toLowerCase();
    const conflict = products.find(p => {
      if (editing && String(p._id) === String(editing._id)) return false;
      return (p.code || '').trim().toLowerCase() === trimCode;
    });
    if (conflict) {
      setFormError(`Code "${rawCode}" is already used by "${conflict.name}". Duplicate code is not allowed.`);
      setSaving(false);
      return;
    }

    // Client-side duplicate name check
    const trimName = (form.name || '').trim().toLowerCase();
    if (!trimName) {
      setFormError('Product name is required.');
      setSaving(false);
      return;
    }
    const nameConflict = products.find(p => {
      if (editing && String(p._id) === String(editing._id)) return false;
      return p.name.trim().toLowerCase() === trimName;
    });
    if (nameConflict) {
      setFormError(`A product named "${form.name.trim()}" already exists (Code: ${nameConflict.code || 'no code'}). Duplicate name is not allowed.`);
      setSaving(false);
      return;
    }

    const payload = {
      code: form.code,
      name: form.name,
      category: String(form.category || '').trim() || 'General',
      parentCategory: String(form.parentCategory || '').trim() || 'FOOD',
      uom: String(form.uom || '').trim() || 'Pcs',
      description: String(form.description || '').trim(),
      sellingPrice: form.sellingPrice === '' ? 0 : Number(form.sellingPrice),
      imageUrl: form.imageUrl || '',
      ingredients: form.ingredients.map(({ material, quantity, unit }) => ({
        material,
        quantity: quantity === '' ? 0 : Number(quantity),
        unit: unit || '',
      })),
    };
    try {
      if (editing) {
        await api.put(`/products/${editing._id}`, payload);
      } else {
        await api.post('/products', payload);
      }
      if (payload.category) {
        setCustomCategories(saveStoredCustomOption('baba_roti_custom_product_cats', payload.category, DEFAULT_CHILD_CATEGORIES));
      }
      if (payload.parentCategory) {
        setCustomParentCategories(saveStoredCustomOption('baba_roti_custom_parent_cats', payload.parentCategory, DEFAULT_PARENT_CATEGORIES));
      }
      if (payload.uom) {
        setCustomUoms(saveStoredCustomOption('baba_roti_custom_product_uoms', payload.uom));
      }
      if (payload.description) {
        setCustomDescriptions(saveStoredCustomOption('baba_roti_custom_product_descs', payload.description, DEFAULT_PRODUCT_DESCRIPTIONS));
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save product.');
    } finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Remove this product?')) return;
    await api.delete(`/products/${id}`);
    load();
  };
  const handleBulkDelete = async () => {
    if (!confirm(`Delete ${selected.size} selected product(s)? This cannot be undone.`)) return;
    await api.delete('/products/bulk', { data: { ids: [...selected] } });
    load();
  };
  // ── Ingredient builder ──
  const addIngredient = () =>
    setForm((f) => ({ ...f, ingredients: [...f.ingredients, { material: '', materialName: '', unit: '', quantity: 1 }] }));

  const removeIngredient = (idx) =>
    setForm((f) => ({ ...f, ingredients: f.ingredients.filter((_, i) => i !== idx) }));

  const updateIngredient = (idx, field, value) =>
    setForm((f) => {
      const ings = [...f.ingredients];
      ings[idx] = { ...ings[idx], [field]: value };
      if (field === 'material') {
        const mat = materials.find((m) => m._id === value);
        ings[idx].materialName = mat?.name ?? '';
        ings[idx].unit = mat?.unit ?? '';
      }
      return { ...f, ingredients: ings };
    });

  // ── Excel ──
  const handleExport = async () => {
    const res = await api.get('/products/export/excel', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a'); a.href = url; a.download = 'products.xlsx'; a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';

    setImportResult(null);
    setImportProgress({ percent: 0, current: 0, total: 0, created: 0, updated: 0, skipped: 0, running: true });

    const fd = new FormData();
    fd.append('file', file);

    // Get the auth token from localStorage
    const stored = localStorage.getItem('hotelStockAuth');
    const token = stored ? JSON.parse(stored).token : '';
    const baseURL = import.meta.env.VITE_API_URL || '/api';
    try {
      const response = await fetch(`${baseURL}/products/import/excel`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || `Server returned status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // Parse SSE lines
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete line

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const msg = JSON.parse(line.slice(6));
            if (msg.type === 'start') {
              setImportProgress(p => ({ ...p, total: msg.total }));
            } else if (msg.type === 'progress') {
              setImportProgress({
                running: true,
                percent: msg.percent,
                current: msg.current,
                total: msg.total,
                created: msg.created,
                updated: msg.updated,
                skipped: msg.skipped,
              });
            } else if (msg.type === 'done') {
              setImportProgress(null);
              setImportResult({
                message: `Import complete — ${msg.created} created, ${msg.updated} updated, ${msg.skipped} skipped out of ${msg.total} rows`,
                errors: msg.errors || [],
              });
              load();
            }
          } catch { /* skip malformed line */ }
        }
      }
    } catch (err) {
      setImportProgress(null);
      setImportResult({ message: 'Import failed: ' + err.message, errors: [] });
    }
  };

  // ── Download recipe template ──
  const handleDownloadRecipeTemplate = async () => {
    try {
      const stored = localStorage.getItem('hotelStockAuth');
      const token = stored ? JSON.parse(stored).token : '';
      const baseURL = import.meta.env.VITE_API_URL || '/api';
      const res = await fetch(`${baseURL}/products/export/recipe-template`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Failed to download template');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'recipe_template.xlsx'; a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Could not download template: ' + err.message);
    }
  };

  // ── Import recipes from Excel ──
  const handleRecipeImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';

    setRecipeImportResult(null);
    setRecipeImportProgress({ percent: 0, current: 0, total: 0, updated: 0, skipped: 0, running: true });

    const fd = new FormData();
    fd.append('file', file);

    const stored = localStorage.getItem('hotelStockAuth');
    const token = stored ? JSON.parse(stored).token : '';
    const baseURL = import.meta.env.VITE_API_URL || '/api';

    try {
      const response = await fetch(`${baseURL}/products/import/recipes`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const msg = JSON.parse(line.slice(6));
            if (msg.type === 'start') {
              setRecipeImportProgress(p => ({ ...p, total: msg.total }));
            } else if (msg.type === 'progress') {
              setRecipeImportProgress({
                running: true,
                percent: msg.percent,
                current: msg.current,
                total: msg.total,
                updated: msg.updated,
                skipped: msg.skipped,
              });
            } else if (msg.type === 'done') {
              setRecipeImportProgress(null);
              setRecipeImportResult({
                message: `Recipe import complete — ${msg.updated} product(s) updated, ${msg.skipped} skipped out of ${msg.total} products`,
                errors: msg.errors || [],
              });
              load();
            }
          } catch { /* skip malformed SSE line */ }
        }
      }
    } catch (err) {
      setRecipeImportProgress(null);
      setRecipeImportResult({ message: 'Import failed: ' + err.message, errors: [] });
    }
  };

  const recipeCost = (p) =>
    p.ingredients?.reduce((sum, ing) => {
      const baseQty = convertUnit(ing.quantity || 0, ing.unit || ing.material?.unit, ing.material?.unit);
      return sum + (ing.material?.unitCost ?? 0) * baseQty;
    }, 0) ?? 0;

  const exportData = useMemo(() => {
    const rows = [];
    for (const p of filteredProducts) {
      const ings = Array.isArray(p.ingredients) ? p.ingredients : [];
      const baseFields = {
        'Product Code': p.code || '',
        'Product Name': p.name || '',
        'Department': p.parentCategory || 'FOOD',
        'Category': p.category || 'General',
        'UOM': p.uom || 'Pcs',
        'Reg. Date': p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-US') : '—',
        'Selling Price (ETB)': Number(p.sellingPrice || 0),
      };
      if (ings.length > 0) {
        for (const ing of ings) {
          rows.push({
            ...baseFields,
            'Recip code': ing.material?.code || '',
            'Ingredient Name': ing.material?.name || '',
            'Quantity': ing.quantity ?? '',
            'Unit': ing.unit || ing.material?.unit || '',
          });
        }
      } else {
        rows.push({
          ...baseFields,
          'Recip code': '',
          'Ingredient Name': '',
          'Quantity': '',
          'Unit': '',
        });
      }
    }
    return rows;
  }, [filteredProducts]);

  // Paginated slice for the table based on filtered products
  const pagedProducts = useMemo(
    () => filteredProducts.slice((page - 1) * pageSize, page * pageSize),
    [filteredProducts, page, pageSize]
  );
  // Reset to page 1 on search, code filter, date filter, recipe filter, or category filter
  useEffect(() => { setPage(1); }, [search, codeFilter, fromDate, toDate, recipeFilter, categoryFilter]);
  const pdfColumns = [
    { header: 'Code', accessor: 'Product Code' },
    { header: 'Product', accessor: 'Product Name' },
    { header: 'Category', accessor: 'Category' },
    { header: 'UOM', accessor: 'UOM', align: 'center' },
    { header: 'Reg. Date', accessor: 'Reg. Date', align: 'center' },
    { header: 'Selling Price', accessor: 'Selling Price (ETB)', align: 'right' },
    { header: 'Recip code', accessor: 'Recip code' },
    { header: 'Ingredient Name', accessor: 'Ingredient Name' },
    { header: 'Qty', accessor: 'Quantity', align: 'right' },
    { header: 'Unit', accessor: 'Unit', align: 'center' },
  ];

  return (
    <div className="space-y-4">
      {/* ── ERP Article Code & Registered Date Filter Panel (Matching Reference UI) ── */}
      <div className="rounded-xl border border-blue-200/90 bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-white p-3.5 shadow-2xs space-y-3">
        {/* Header Breadcrumb & Active Filter Scope Bar */}
        <div className="flex flex-wrap items-center justify-between text-xs gap-2 pb-2.5 border-b border-blue-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-blue-900 flex items-center gap-1">
              <Filter size={13} className="text-blue-600" /> Documents - Products
            </span>
            <span className="text-ink-300">|</span>
            <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 font-semibold text-[11px] text-blue-800">
              Search / Code: <strong className="font-mono">{codeFilter.trim() || search.trim() || 'All'}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-indigo-100 px-2 py-0.5 font-semibold text-[11px] text-indigo-800">
              <Calendar size={11} className="text-indigo-600" />
              Date: <strong>{fromDate && toDate ? (fromDate === toDate ? fromDate : `${fromDate} - ${toDate}`) : fromDate ? `From ${fromDate}` : toDate ? `Up to ${toDate}` : 'All Dates'}</strong>
            </span>
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
              {filteredProducts.length} item{filteredProducts.length !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white hover:bg-blue-50 text-blue-700 px-3 py-1.5 text-xs font-semibold shadow-2xs transition cursor-pointer"
              title="Filter and show registered products"
            >
              <Eye size={14} /> Show
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 px-2.5 py-1.5 text-xs font-semibold shadow-2xs transition cursor-pointer"
              title="Reset all filters and reload"
            >
              <RotateCcw size={14} /> Refresh
            </button>
            <ExportDropdown
              data={exportData}
              fileName="menu_recipes_catalog"
              pdfTitle="Menu & Recipes Catalog"
              pdfColumns={pdfColumns}
              showImport={canEdit}
              onImport={() => importRef.current?.click()}
              importLabel="Import Excel"
            />
          </div>
        </div>

        {/* Filter Inputs Grid: Unified Search & Date Presets */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          {/* 1. Search by Name or Code */}
          <div className="lg:col-span-6">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-500 mb-1">
              Search by Code or Name
            </label>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products by code or name (e.g. p-00189-HO, Burger)..."
                className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-9 pr-7 text-xs font-medium outline-none focus:border-blue-500 shadow-2xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-600"
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* 2. Registered Date Filter (By Date Registered / Active) */}
          <div className="lg:col-span-6">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-ink-500 flex items-center gap-1">
                <Calendar size={12} className="text-blue-600" /> Filter by Registered Date
              </label>
              <div className="flex items-center gap-1 text-[10px]">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: 'this_week', label: 'This Week' },
                  { id: 'this_month', label: 'This Month' },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyDatePreset(preset.id)}
                    className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${datePreset === preset.id
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                      }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => { setFromDate(e.target.value); setDatePreset('custom'); }}
                className="flex-1 rounded-lg border border-ink-200 bg-white px-2.5 py-1 text-xs text-ink-800 outline-none focus:border-blue-500 shadow-2xs font-medium"
                title="Registered From Date"
              />
              <span className="text-ink-400 text-xs font-bold">-</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => { setToDate(e.target.value); setDatePreset('custom'); }}
                className="flex-1 rounded-lg border border-ink-200 bg-white px-2.5 py-1 text-xs text-ink-800 outline-none focus:border-blue-500 shadow-2xs font-medium"
                title="Registered To Date"
              />
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => { setFromDate(''); setToDate(''); setDatePreset('all'); }}
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shadow-2xs cursor-pointer"
                  title="Clear date filter"
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Toolbar Actions (Bulk, Import, Recipe Tools) ── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {/* Bulk delete — shown when items selected and user has delete privilege */}
          {canDelete && selected.size > 0 && (
            <button
              onClick={handleBulkDelete}
              className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-100"
            >
              <Trash2 size={15} /> Delete {selected.size} selected
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input ref={importRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImport} />

          {/* Import Recipes button */}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={handleDownloadRecipeTemplate}
                title="Download recipe template (pre-filled with all products)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
              >
                <Download size={14} /> Recipe Template
              </button>
              <button
                onClick={() => recipeImportRef.current?.click()}
                title="Import ingredient recipes from Excel"
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100 transition"
              >
                <Upload size={14} /> Import Recipes
              </button>
              <input ref={recipeImportRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleRecipeImport} />

              {/* Bulk AI Images Generator Button */}
              <button
                onClick={handleBulkAiImages}
                disabled={bulkAiProgress?.running}
                title="Automatically detect food names and generate authentic dish photos with AI"
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-gradient-to-r from-indigo-50 via-purple-50 to-pink-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:from-indigo-100 hover:to-purple-100 transition shadow-2xs"
              >
                {bulkAiProgress?.running ? (
                  <Loader2 size={14} className="animate-spin text-indigo-600" />
                ) : (
                  <Sparkles size={14} className="text-amber-500 animate-pulse" />
                )}
                Auto AI Images
                {products.filter((p) => !p.imageUrl).length > 0 && (
                  <span className="rounded-full bg-indigo-200/80 px-1.5 py-0.2 text-[10px] font-bold text-indigo-900">
                    {products.filter((p) => !p.imageUrl).length}
                  </span>
                )}
              </button>
            </div>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={openBulkEdit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 shadow-xs hover:bg-amber-100 transition"
              title="Bulk edit menu prices, names, codes, categories, and departments"
            >
              <Pencil size={14} />
              <span>Bulk Edit</span>
            </button>
          )}

          {canEdit && (
            <Button style={{ background: 'linear-gradient(135deg,#1a56db,#0d2d80)', color: 'white' }} onClick={openCreate}>
              <Plus size={16} /> Add product
            </Button>
          )}
        </div>
      </div>

      {/* Bulk AI Images progress bar */}
      {bulkAiProgress?.running && (
        <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-purple-50 px-4 py-3 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 font-semibold text-indigo-900">
              <Sparkles size={15} className="animate-pulse text-indigo-600" />
              Generating photorealistic AI food photos for menu items…
            </span>
            <span className="tabular text-indigo-700 font-bold">In progress</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-indigo-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all duration-300 animate-pulse"
              style={{ width: `${Math.max(bulkAiProgress.percent, 35)}%` }}
            />
          </div>
          <p className="text-xs text-indigo-700">
            AI is analyzing dish names, generating culinary food photography, and saving permanently into MongoDB Atlas GridFS…
          </p>
        </div>
      )}

      {bulkAiProgress?.message && !bulkAiProgress.running && (
        <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-indigo-600" />
            <span className="font-semibold">{bulkAiProgress.message}</span>
          </div>
          <button onClick={() => setBulkAiProgress(null)} className="ml-4 text-indigo-400 hover:text-indigo-700">
            <X size={16} />
          </button>
        </div>
      )}

      {bulkAiProgress?.error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <span className="font-semibold">{bulkAiProgress.error}</span>
          <button onClick={() => setBulkAiProgress(null)} className="ml-4 text-rose-400 hover:text-rose-700">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Import progress bar */}
      {importProgress && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-blue-800">Importing products…</span>
            <span className="tabular text-blue-700 font-bold">{importProgress.percent}%</span>
          </div>
          {/* Progress bar */}
          <div className="h-3 w-full overflow-hidden rounded-full bg-blue-200">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-150"
              style={{ width: `${importProgress.percent}%` }}
            />
          </div>
          <div className="flex gap-4 text-xs text-blue-700">
            <span>{importProgress.current} / {importProgress.total} rows</span>
            <span className="text-emerald-700">✓ {importProgress.created} created</span>
            <span className="text-violet-700">↻ {importProgress.updated} updated</span>
            {importProgress.skipped > 0 && <span className="text-amber-700">⚠ {importProgress.skipped} skipped</span>}
          </div>
        </div>
      )}

      {/* Import result */}
      {importResult && (
        <div className="flex items-start justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <div>
            <p className="font-semibold">{importResult.message}</p>
            {importResult.errors?.length > 0 && (
              <ul className="mt-1 list-disc pl-4 text-xs text-red-600 max-h-24 overflow-y-auto">
                {importResult.errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            )}
          </div>
          <button onClick={() => setImportResult(null)} className="ml-4 text-blue-400 hover:text-blue-700"><X size={16} /></button>
        </div>
      )}

      {/* Recipe import progress bar */}
      {recipeImportProgress && (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-violet-800">Importing recipes…</span>
            <span className="tabular text-violet-700 font-bold">{recipeImportProgress.percent}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-violet-200">
            <div
              className="h-full rounded-full bg-violet-600 transition-all duration-150"
              style={{ width: `${recipeImportProgress.percent}%` }}
            />
          </div>
          <div className="flex gap-4 text-xs text-violet-700">
            <span>{recipeImportProgress.current} / {recipeImportProgress.total} rows processed</span>
            <span className="text-emerald-700">✓ {recipeImportProgress.updated} products updated</span>
            {recipeImportProgress.skipped > 0 && <span className="text-amber-700">⚠ {recipeImportProgress.skipped} skipped</span>}
          </div>
        </div>
      )}

      {/* Recipe import result */}
      {recipeImportResult && (
        <div className="flex items-start justify-between rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
          <div>
            <p className="font-semibold">{recipeImportResult.message}</p>
            {recipeImportResult.errors?.length > 0 && (
              <ul className="mt-1 list-disc pl-4 text-xs text-red-600 max-h-24 overflow-y-auto">
                {recipeImportResult.errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            )}
          </div>
          <button onClick={() => setRecipeImportResult(null)} className="ml-4 text-violet-400 hover:text-violet-700"><X size={16} /></button>
        </div>
      )}

      {/* ── Quick Recipe & Category Filter Badges ── */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-blue-200/80 bg-white p-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* All Products */}
          <button
            type="button"
            onClick={() => setRecipeFilter('all')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${recipeFilter === 'all'
              ? 'bg-blue-900 text-white shadow-xs'
              : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
          >
            <span>All Products</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${recipeFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
              {recipeCounts.all}
            </span>
          </button>

          {/* Has Recipe */}
          <button
            type="button"
            onClick={() => setRecipeFilter('has_recipe')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${recipeFilter === 'has_recipe'
              ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-400/40'
              : 'bg-emerald-50 text-emerald-800 border border-emerald-200/80 hover:bg-emerald-100'
              }`}
          >
            <ChefHat size={13} className={recipeFilter === 'has_recipe' ? 'text-white' : 'text-emerald-600'} />
            <span>Has Recipe</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${recipeFilter === 'has_recipe' ? 'bg-white/25 text-white' : 'bg-emerald-200 text-emerald-900'
              }`}>
              {recipeCounts.hasRecipe}
            </span>
          </button>

          {/* No Recipe */}
          <button
            type="button"
            onClick={() => setRecipeFilter('no_recipe')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${recipeFilter === 'no_recipe'
              ? 'bg-amber-500 text-white shadow-xs ring-2 ring-amber-400/40'
              : 'bg-amber-50 text-amber-800 border border-amber-200/80 hover:bg-amber-100'
              }`}
          >
            <AlertCircle size={13} className={recipeFilter === 'no_recipe' ? 'text-white' : 'text-amber-600'} />
            <span>No Recipe</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${recipeFilter === 'no_recipe' ? 'bg-white/25 text-white' : 'bg-amber-200 text-amber-900'
              }`}>
              {recipeCounts.noRecipe}
            </span>
          </button>

          {productConflicts.flaggedCount > 0 && (
            <button
              type="button"
              onClick={() => setRecipeFilter(recipeFilter === 'warnings' ? 'all' : 'warnings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${recipeFilter === 'warnings'
                ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-400/40'
                : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                }`}
              title="Show products with duplicate name, duplicate code, or missing code"
            >
              <AlertTriangle size={13} className={recipeFilter === 'warnings' ? 'text-white' : 'text-rose-600'} />
              <span>Warnings</span>
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${recipeFilter === 'warnings' ? 'bg-white/25 text-white' : 'bg-rose-200 text-rose-900'
                }`}>
                {productConflicts.flaggedCount}
              </span>
            </button>
          )}
        </div>

        {/* Quick Category Filter */}
        {uniqueCategories.length > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-ink-600 self-end sm:self-auto">
            <span className="font-medium text-ink-400">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-ink-200 bg-white px-2.5 py-1 text-xs font-medium text-ink-700 outline-none focus:border-blue-500 shadow-2xs"
            >
              <option value="all">All Categories ({products.length})</option>
              {uniqueCategories.map((c) => (
                <option key={c} value={c}>{c} ({categoryCountsMap[c] || 0})</option>
              ))}
            </select>
            {(recipeFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => { setRecipeFilter('all'); setCategoryFilter('all'); }}
                className="text-xs text-ink-400 hover:text-ink-700 underline pl-1"
                title="Reset filters"
              >
                Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* Active Filter Helper Banner when Category is Narrowed Down */}
      {categoryFilter !== 'all' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50/90 border border-blue-200 px-3.5 py-2 text-xs text-blue-900 shadow-2xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-blue-700">Category:</span>
            <span className="rounded-md bg-blue-100 px-2 py-0.5 text-blue-950 font-bold">{categoryFilter}</span>
            <span className="text-blue-600 font-medium">({filteredProducts.length} of {categoryCountsMap[categoryFilter] || 0} items)</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {recipeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className="font-bold text-blue-700 hover:text-blue-950 underline cursor-pointer"
              >
                View all {globalRecipeCounts[recipeFilter === 'has_recipe' ? 'hasRecipe' : 'noRecipe']} {recipeFilter === 'has_recipe' ? 'with Recipe' : 'without Recipe'} items across all categories
              </button>
            )}
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className="rounded-lg bg-white border border-blue-300 px-2 py-0.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 shadow-2xs transition cursor-pointer"
              title="Show all categories"
            >
              Show All Categories
            </button>
          </div>
        </div>
      )}

      {/* ── Table with inline checkboxes ── */}
      <div className="overflow-hidden rounded-xl border border-blue-200/70 bg-white shadow-soft">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm" style={{ borderCollapse: 'collapse' }}>
            <thead style={{ background: 'linear-gradient(90deg, #1e3a8a 0%, #1d4ed8 50%, #2563eb 100%)' }}>
              <tr>
                {canDelete && (
                  <th className="w-10 px-4 py-2.5" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>
                    <input
                      type="checkbox"
                      checked={allChecked}
                      ref={(el) => { if (el) el.indeterminate = someChecked && !allChecked; }}
                      onChange={toggleAll}
                      className="h-4 w-4 rounded border-white/40 accent-white cursor-pointer"
                    />
                  </th>
                )}
                <th className="whitespace-nowrap px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>Code</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>Product</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>Category</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>UOM</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>Reg. Date</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>Ingredients</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>Selling Price</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>Photo / Image</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-blue-100" style={{ borderBottom: '1px solid rgba(147,197,253,0.3)' }}>Actions</th>
              </tr>
            </thead>
            <tbody style={{ borderTop: 'none' }}>
              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={(canDelete ? 1 : 0) + 9} className="px-4 py-10 text-center text-ink-400">
                    {recipeFilter === 'has_recipe'
                      ? 'No products with recipes found.'
                      : recipeFilter === 'no_recipe'
                        ? 'No products without recipes found.'
                        : categoryFilter !== 'all'
                          ? `No products found in category "${categoryFilter}".`
                          : (fromDate || toDate || search || codeFilter)
                            ? (
                              <div className="space-y-2 py-4">
                                <p className="text-sm font-semibold text-slate-700">
                                  No registered products found matching the selected {fromDate || toDate ? 'date range' : 'search criteria'}.
                                </p>
                                <p className="text-xs text-slate-500">
                                  Click below to clear all filters and view all products in the catalog.
                                </p>
                                <button
                                  type="button"
                                  onClick={handleRefresh}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-semibold shadow-xs transition cursor-pointer"
                                >
                                  <RotateCcw size={13} /> View All Products
                                </button>
                              </div>
                            )
                            : 'No products yet. Add your first product or import from Excel.'}
                  </td>
                </tr>
              )}
              {pagedProducts.map((p) => {
                const conflict = productConflicts.byId.get(String(p._id));
                return (
                  <tr
                    key={p._id}
                    className={`hover:bg-ink-50/50 ${conflict?.hasWarning ? 'bg-amber-50/50' : ''} ${selected.has(p._id) ? 'bg-blue-50/60' : ''}`}
                  >
                    {canDelete && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(p._id)}
                          onChange={() => toggleOne(p._id)}
                          className="h-4 w-4 rounded border-ink-300 accent-blue-600 cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-400">
                      <div>{p.code || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <button onClick={() => openDetail(p)} className="font-medium text-blue-700 hover:underline text-left">
                          {p.name}
                        </button>
                        {conflict?.hasWarning && (
                          <RowWarningFlag conflict={conflict} canEdit={canEdit} onEdit={() => openEdit(p)} />
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-700">
                      {p.category}
                      {p.parentCategory && <span className="ml-1 text-xs text-ink-400">/ {p.parentCategory}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-500">{p.uom || 'Pcs'}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-center">
                      {p.createdAt ? (
                        <div className="inline-flex flex-col items-center">
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 font-medium font-mono border border-slate-200" title={`Registered: ${new Date(p.createdAt).toLocaleString('en-US')}${p.updatedAt ? `\nLast Updated: ${new Date(p.updatedAt).toLocaleString('en-US')}` : ''}`}>
                            <Calendar size={11} className="text-blue-600" />
                            {new Date(p.createdAt).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })}
                          </span>
                          {p.updatedAt && new Date(p.updatedAt).toDateString() !== new Date(p.createdAt).toDateString() && (
                            <span className="text-[10px] text-ink-400 font-mono mt-0.5" title={`Updated: ${new Date(p.updatedAt).toLocaleString('en-US')}`}>
                              upd {new Date(p.updatedAt).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' })}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-ink-300 font-mono">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {p.ingredients && p.ingredients.length > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                          <ChefHat size={12} className="text-emerald-600" />
                          {p.ingredients.length} item{p.ingredients.length !== 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
                          0 items (no recipe)
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium tabular">
                      ETB {p.sellingPrice !== undefined && p.sellingPrice !== null
                        ? Number(p.sellingPrice).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
                        : '0.00'}
                    </td>
                    {/* Photo / Image column */}
                    <td className="whitespace-nowrap px-4 py-2 text-center">
                      {p.imageUrl ? (
                        <div className="relative group inline-flex items-center justify-center">
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            onClick={() => setImageModalProduct(p)}
                            className="h-10 w-10 rounded-lg object-cover border border-slate-200 shadow-2xs cursor-pointer transition hover:scale-105 hover:ring-2 hover:ring-blue-500"
                            title="Click to view or edit image"
                            onError={(e) => {
                              e.currentTarget.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="%2394a3b8" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';
                            }}
                          />
                          {canEdit && (
                            <button
                              onClick={() => setImageModalProduct(p)}
                              className="absolute -bottom-1 -right-1 rounded-full bg-white p-0.5 shadow-sm border border-slate-200 text-slate-500 hover:text-blue-600 transition"
                              title="Change image"
                            >
                              <Pencil size={10} />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          {canEdit ? (
                            <>
                              <button
                                onClick={() => handleQuickGenerateAi(p)}
                                disabled={generatingAiRowId === p._id}
                                className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-200/90 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:from-indigo-100 hover:to-purple-100 shadow-2xs transition disabled:opacity-50"
                                title="Detect food name and generate image with AI"
                              >
                                {generatingAiRowId === p._id ? (
                                  <>
                                    <Loader2 size={12} className="animate-spin text-indigo-600" />
                                    <span className="text-[10px]">AI...</span>
                                  </>
                                ) : (
                                  <>
                                    <Sparkles size={12} className="text-amber-500 animate-pulse" />
                                    <span>AI Photo</span>
                                  </>
                                )}
                              </button>
                              <button
                                onClick={() => handleTriggerQuickUpload(p)}
                                disabled={generatingAiRowId === p._id}
                                className="rounded-lg bg-slate-50 border border-slate-200 p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition"
                                title="Upload image from computer"
                              >
                                <Upload size={12} />
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">No image</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(p)}
                          className="rounded-md p-1.5 text-blue-600 hover:bg-blue-50 hover:text-blue-800 transition cursor-pointer"
                          title="View product & security audit details"
                        >
                          <Eye size={15} />
                        </button>
                        {canEdit && (
                          <button
                            onClick={() => setImageModalProduct(p)}
                            className="rounded-md p-1.5 text-ink-400 hover:bg-indigo-50 hover:text-indigo-600 transition"
                            title="Import / Edit Image (Upload or AI)"
                          >
                            <Camera size={15} />
                          </button>
                        )}
                        {canEdit && (
                          <button onClick={() => openEdit(p)} className="rounded-md p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700" title="Edit">
                            <Pencil size={15} />
                          </button>
                        )}
                        {canDelete && (
                          <button onClick={() => handleDelete(p._id)} className="rounded-md p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Delete">
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>{/* end overflow-x-auto */}

        {/* Pagination */}
        <Pagination
          page={page}
          pageSize={pageSize}
          total={filteredProducts.length}
          onPage={setPage}
          onPageSize={(s) => { setPageSize(s); setPage(1); }}
        />
      </div>

      {/* ── Add / Edit Modal ── */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit product' : 'Add product'} width="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink-600">Code *</label>
              <div className="flex items-center gap-1.5">
                <input
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="e.g. P-0013"
                  className="flex-1 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={generateCode}
                  title="Auto-generate next code"
                  className="flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition whitespace-nowrap"
                >
                  <Zap size={13} className="text-amber-500" />
                  Auto
                </button>
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-sm font-medium text-ink-600">UOM (International Unit)</label>
                <button
                  type="button"
                  onClick={() => {
                    const next = !isCustomUom;
                    setIsCustomUom(next);
                    if (next) setForm((f) => ({ ...f, uom: '' }));
                    else if (!form.uom) setForm((f) => ({ ...f, uom: 'Pcs' }));
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap"
                >
                  {isCustomUom ? '← Units list' : '+ Register new'}
                </button>
              </div>
              <UnitSelect
                value={form.uom}
                onChange={(val) => setForm({ ...form, uom: val })}
                placeholder="Pcs"
                customMode={isCustomUom}
                onCustomModeChange={setIsCustomUom}
                extraOptions={customUoms}
                className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-800 outline-none focus:border-blue-500 cursor-pointer"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-sm font-medium text-ink-600">Product name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Baba Roti  CaféBurger"
                className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-blue-500" />
            </div>
            <div className="col-span-2">
              <LiveConflictAlert live={liveProductConflicts} canEdit={canEdit} onEditExisting={(item) => openEdit(item)} />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-sm font-medium text-ink-600">Child Category</label>
                <button
                  type="button"
                  onClick={() => {
                    const next = !isCustomCategory;
                    setIsCustomCategory(next);
                    if (!next && !form.category) {
                      setForm(f => ({ ...f, category: 'General' }));
                    }
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                >
                  {isCustomCategory ? '← Choose from list' : '+ Type new'}
                </button>
              </div>
              {isCustomCategory ? (
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  placeholder="Type new category..."
                  autoFocus
                  className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              ) : (
                <select
                  value={form.category || 'General'}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setIsCustomCategory(true);
                      setForm({ ...form, category: '' });
                    } else {
                      setForm({ ...form, category: e.target.value });
                    }
                  }}
                  className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  {suggestedCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">+ Enter custom category...</option>
                </select>
              )}
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-sm font-medium text-ink-600">Parent Category</label>
                <button
                  type="button"
                  onClick={() => {
                    const next = !isCustomParentCategory;
                    setIsCustomParentCategory(next);
                    if (next) {
                      setForm((f) => ({ ...f, parentCategory: '' }));
                    } else if (!form.parentCategory) {
                      setForm((f) => ({ ...f, parentCategory: 'FOOD' }));
                    }
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap"
                >
                  {isCustomParentCategory ? '← Choose from list' : '+ Register new'}
                </button>
              </div>
              {isCustomParentCategory ? (
                <input
                  type="text"
                  value={form.parentCategory}
                  onChange={(e) => setForm({ ...form, parentCategory: e.target.value })}
                  placeholder="Type new parent category…"
                  autoFocus
                  className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              ) : (
                <select
                  value={form.parentCategory || 'FOOD'}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setIsCustomParentCategory(true);
                      setForm({ ...form, parentCategory: '' });
                    } else {
                      setForm({ ...form, parentCategory: e.target.value });
                    }
                  }}
                  className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  {suggestedParentCategories.map((pc) => (
                    <option key={pc} value={pc}>{pc}</option>
                  ))}
                  <option value="__custom__">+ Register new parent category…</option>
                </select>
              )}
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink-600">Selling price (ETB)</label>
              <input type="number" step="any" min="0" value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-blue-500" />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-sm font-medium text-ink-600">Description</label>
                <button
                  type="button"
                  onClick={() => {
                    const next = !isCustomDescription;
                    setIsCustomDescription(next);
                    if (next) {
                      setForm((f) => ({ ...f, description: '' }));
                    } else if (!form.description) {
                      setForm((f) => ({ ...f, description: DEFAULT_PRODUCT_DESCRIPTIONS[0] }));
                    }
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap"
                >
                  {isCustomDescription ? '← Choose preset' : '+ Type manual'}
                </button>
              </div>
              {isCustomDescription ? (
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Type manual food / menu description…"
                  autoFocus
                  className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              ) : (
                <select
                  value={form.description || ''}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setIsCustomDescription(true);
                      setForm({ ...form, description: '' });
                    } else {
                      setForm({ ...form, description: e.target.value });
                    }
                  }}
                  className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm text-ink-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="">Select description preset…</option>
                  {suggestedDescriptions.map((desc) => (
                    <option key={desc} value={desc}>{desc}</option>
                  ))}
                  <option value="__custom__">✏️ Type manual description…</option>
                </select>
              )}
            </div>

            {/* Product Image (Manual & AI) */}
            <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Camera size={14} className="text-blue-600" />
                  Product Image (Menu Photo)
                </label>
                {form.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, imageUrl: '' }))}
                    className="text-xs text-rose-600 hover:text-rose-700 hover:underline"
                  >
                    Remove Image
                  </button>
                )}
              </div>

              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
                  {form.imageUrl ? (
                    <img
                      src={form.imageUrl}
                      alt={form.name}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="%2394a3b8" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';
                      }}
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center text-slate-300">
                      <Camera size={20} />
                      <span className="text-[9px] text-slate-400 font-medium">No Image</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <input
                    ref={formImageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={handleFormImageUpload}
                  />
                  <button
                    type="button"
                    onClick={() => formImageInputRef.current?.click()}
                    disabled={formAiGenerating}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs disabled:opacity-50"
                  >
                    <Upload size={13} className="text-blue-600" />
                    📁 Upload from Computer
                  </button>

                  <button
                    type="button"
                    onClick={handleFormAiGenerate}
                    disabled={formAiGenerating}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:from-blue-700 hover:to-indigo-700 active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {formAiGenerating ? (
                      <>
                        <Loader2 size={13} className="animate-spin text-white" />
                        <span>AI Generating...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={13} className="text-amber-300 animate-pulse" />
                        <span>✨ Generate with AI</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Recipe */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-sm font-semibold text-ink-700">
                <ChefHat size={16} className="text-blue-600" /> Recipe Ingredients
              </label>
              <button type="button" onClick={addIngredient}
                className="flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                <Plus size={13} /> Add ingredient
              </button>
            </div>
            {form.ingredients.length === 0 && (
              <p className="rounded-lg border border-dashed border-ink-200 py-4 text-center text-xs text-ink-400">
                No ingredients yet — click "Add ingredient" to build the recipe.
              </p>
            )}
            <div className="space-y-2">
              {form.ingredients.map((ing, idx) => {
                const mat = materials.find((m) => m._id === ing.material);
                const ingUnit = ing.unit || mat?.unit || '';
                const convPreview = mat ? getConversionPreview(ing.quantity, ingUnit, mat.unit) : null;
                const baseQty = mat ? convertUnit(Number(ing.quantity) || 0, ingUnit, mat.unit) : 0;
                const lineCost = mat ? baseQty * (mat.unitCost ?? 0) : 0;
                return (
                  <div key={idx} className="rounded-lg border border-ink-100 bg-ink-50/40 p-2 space-y-1.5">
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <div className="w-full sm:w-auto flex-1 min-w-[180px]">
                        <SearchableSelect
                          required
                          placeholder="Select raw material or prepared item…"
                          options={materials.map(m => ({
                            ...m,
                            name: `${m.name} (${m.unit})${m.isProduced ? (m.productionStation === 'bar' ? ' ☕ [Bar Prepared]' : ' 🍳 [Kitchen Prepared]') : ''}`
                          }))}
                          value={ing.material}
                          onChange={(val) => updateIngredient(idx, 'material', val)}
                        />
                      </div>
                      <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
                        <input type="number" step="any" min="0" required value={ing.quantity}
                          onChange={(e) => updateIngredient(idx, 'quantity', e.target.value)}
                          className="w-20 rounded-lg border border-ink-200 bg-white px-2 py-2 text-sm outline-none focus:border-blue-500 text-center font-bold"
                          placeholder="Qty" />
                        <UnitSelect
                          compact
                          value={ing.unit || mat?.unit || ''}
                          baseUnit={mat?.unit || ''}
                          placeholder="Unit"
                          onChange={(val) => updateIngredient(idx, 'unit', val)}
                          title="Recipe ingredient unit (auto-converts to material stock unit)"
                        />
                        <button type="button" onClick={() => removeIngredient(idx)}
                          className="rounded-md p-1.5 text-ink-300 hover:bg-red-50 hover:text-red-500 shrink-0">
                          <X size={15} />
                        </button>
                      </div>
                    </div>
                    {(mat?.isProduced || convPreview || mat) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {mat && (
                            <span className="text-ink-500">
                              Stock unit: <strong className="text-ink-700">{mat.unit}</strong>
                            </span>
                          )}
                          {convPreview && (
                            <span className={`inline-flex items-center rounded px-1.5 py-0.5 font-semibold ${convPreview.compatible ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-800'}`}>
                              {convPreview.text}
                            </span>
                          )}
                          {mat?.isProduced && (
                            <span className="text-[10px] text-amber-700 font-bold">
                              ★ Prepared in {mat.productionStation === 'bar' ? 'Bar Store' : 'Kitchen Store'}
                            </span>
                          )}
                        </div>
                        {mat && (
                          <span className="font-semibold text-ink-700 tabular-nums">
                            ETB {lineCost.toFixed(2)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {(form.ingredients?.length > 0) && (
              <div className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-sm flex items-center justify-between">
                <span className="text-ink-500">Estimated recipe cost (unit-converted): </span>
                <span className="font-semibold text-blue-700">
                  ETB {(form.ingredients || []).reduce((sum, ing) => {
                    const mat = materials.find((m) => m._id === ing.material);
                    if (!mat) return sum;
                    const baseQty = convertUnit(Number(ing.quantity) || 0, ing.unit || mat.unit, mat.unit);
                    return sum + (mat.unitCost ?? 0) * baseQty;
                  }, 0).toFixed(2)}
                </span>
              </div>
            )}
          </div>

          {formError && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-700">
              <span className="shrink-0">⚠</span> {formError}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving} style={{ background: 'linear-gradient(135deg,#1a56db,#0d2d80)', color: 'white', opacity: saving ? 0.6 : 1 }}>
              {saving ? 'Saving…' : (editing ? 'Save changes' : 'Add product')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Detail Modal ── */}
      <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title={selectedProduct?.name ?? ''} width="max-w-lg">
        {selectedProduct && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-xs text-ink-400">Code</p><p className="font-mono font-medium">{selectedProduct.code || '—'}</p></div>
              <div><p className="text-xs text-ink-400">UOM</p><p className="font-medium">{selectedProduct.uom || 'Pcs'}</p></div>
              <div><p className="text-xs text-ink-400">Child Category</p><p className="font-medium">{selectedProduct.category || '—'}</p></div>
              <div><p className="text-xs text-ink-400">Parent Category</p><p className="font-medium">{selectedProduct.parentCategory || '—'}</p></div>
              <div><p className="text-xs text-ink-400">Selling Price</p><p className="font-medium">ETB {selectedProduct.sellingPrice !== undefined ? Number(selectedProduct.sellingPrice).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) : '—'}</p></div>
              <div>
                <p className="text-xs text-ink-400">Registered Date</p>
                <p className="font-medium text-xs text-ink-800 flex items-center gap-1.5 mt-0.5">
                  <Calendar size={13} className="text-blue-600" />
                  {selectedProduct.createdAt ? new Date(selectedProduct.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
                </p>
              </div>
              <div className="col-span-2"><p className="text-xs text-ink-400">Description</p><p className="font-medium">{selectedProduct.description || '—'}</p></div>
            </div>

            {/* Security & Audit Record */}
            <RecordAuditTrail record={selectedProduct} showRecipeAudit={true} />

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink-700">
                <ChefHat size={15} className="text-blue-600" /> Recipe
              </p>
              {selectedProduct.ingredients?.length === 0 ? (
                <p className="text-sm text-ink-400">No ingredients defined.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink-100 text-left text-xs text-ink-400">
                      <th className="pb-1 font-medium">Ingredient</th>
                      <th className="pb-1 font-medium text-right">Qty</th>
                      <th className="pb-1 font-medium text-right">Unit Cost</th>
                      <th className="pb-1 font-medium text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedProduct.ingredients.map((ing, i) => {
                      const ingDetail = selectedProduct.costBreakdown?.ingredients?.[i];
                      const unitCost = ingDetail ? ingDetail.effectiveUnitCost : (ing.material?.unitCost ?? 0);
                      const cost = ingDetail ? ingDetail.subtotal : (unitCost * ing.quantity);
                      const isAdjusted = ingDetail && ingDetail.effectiveUnitCost !== ingDetail.baseUnitCost;

                      return (
                        <tr key={i} className="border-b border-ink-50">
                          <td className="py-1.5 font-medium text-ink-800">{ing.material?.name ?? '—'}</td>
                          <td className="py-1.5 text-right tabular">
                            {ing.quantity} {ing.unit || ing.material?.unit}
                            {ingDetail && ing.unit && ing.material?.unit && ingDetail.baseQuantity !== ing.quantity && (
                              <span className="block text-[10px] text-ink-400">
                                (= {ingDetail.baseQuantity} {ing.material.unit})
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 text-right tabular text-ink-600">
                            ETB {unitCost.toFixed(2)}
                            {isAdjusted && (
                              <span className="ml-1 text-[10px] text-amber-600 font-normal">
                                (base: {ingDetail.baseUnitCost.toFixed(2)})
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 text-right tabular font-bold text-ink-900">ETB {cost.toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3} className="pt-2 text-right text-xs font-semibold text-ink-500">Raw Material Cost</td>
                      <td className="pt-2 text-right font-bold text-blue-700">ETB {(selectedProduct.costBreakdown?.rawMaterialCost ?? recipeCost(selectedProduct)).toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
              )}

              {/* Cost Breakdown Panel */}
              {selectedProduct.costBreakdown && (
                <div className="mt-4 rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-teal-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-emerald-100 bg-emerald-100/50">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">Full Cost Breakdown (Culinary Cost Sheet)</p>
                  </div>
                  <table className="w-full text-xs">
                    <tbody>
                      {[
                        { label: 'Raw Material Cost (Ingredients Total)', value: selectedProduct.costBreakdown.rawMaterialCost, color: 'text-ink-700 font-bold' },
                        { label: `+ Contingency (${selectedProduct.costBreakdown.contingencyPercent ?? selectedProduct.costBreakdown.settings?.contingencyPercent}%)`, value: selectedProduct.costBreakdown.contingencyAmount, color: 'text-amber-600' },
                        { label: `+ Overhead (${selectedProduct.costBreakdown.overheadPercent ?? selectedProduct.costBreakdown.settings?.overheadPercent}%)`, value: selectedProduct.costBreakdown.overheadAmount, color: 'text-violet-600' },
                        { label: `+ Spice Cost (${selectedProduct.costBreakdown.spiceCostPercent ?? selectedProduct.costBreakdown.settings?.spiceCostPercent ?? 5}%)`, value: selectedProduct.costBreakdown.spiceAmount, color: 'text-rose-600' },
                        { label: 'Total Recipe Cost (Grand Total)', value: selectedProduct.costBreakdown.totalCost, color: 'text-ink-900 font-black', divider: true },
                        { label: `Suggested Price @ ${selectedProduct.costBreakdown.settings?.defaultFoodCostPercent}% Food Cost`, value: selectedProduct.costBreakdown.suggestedSellingPrice, color: 'text-emerald-700 font-black' },
                      ].map(({ label, value, color, divider }) => (
                        <tr key={label} className={divider ? 'border-t border-emerald-200' : ''}>
                          <td className="px-4 py-1.5 text-ink-600">{label}</td>
                          <td className={`px-4 py-1.5 text-right tabular ${color}`}>ETB {Number(value ?? 0).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {/* Selling price benchmarks */}
                  <div className="px-4 py-2.5 border-t border-emerald-200 bg-emerald-100/30">
                    <p className="text-[10px] font-bold text-emerald-700 mb-2">Selling Price Benchmarks</p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { pct: 30, val: selectedProduct.costBreakdown.sellingAt30pct },
                        { pct: 35, val: selectedProduct.costBreakdown.sellingAt35pct },
                        { pct: 40, val: selectedProduct.costBreakdown.sellingAt40pct },
                        { pct: 50, val: selectedProduct.costBreakdown.sellingAt50pct },
                      ].map(({ pct, val }) => (
                        <div key={pct} className="rounded-lg bg-white border border-emerald-200 px-3 py-1.5 text-center">
                          <p className="text-[9px] text-ink-400">Food cost {pct}%</p>
                          <p className="font-black text-emerald-800 text-xs">ETB {Number(val ?? 0).toFixed(2)}</p>
                        </div>
                      ))}
                    </div>
                    {selectedProduct.costBreakdown.settings?.rawMaterialPriceAdjustValue > 0 && (
                      <p className="text-[10px] text-amber-600 mt-2 font-semibold">
                        ⚡ Price adjustment applied: +{selectedProduct.costBreakdown.settings.rawMaterialPriceAdjustValue}{selectedProduct.costBreakdown.settings.rawMaterialPriceAdjustType === 'percent' ? '%' : ' ETB'} on all raw material costs
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={() => setDetailOpen(false)}>Close</Button>
              {canEdit && (
                <>
                  <Button
                    style={{ background: 'linear-gradient(135deg,#4f46e5,#3730a3)', color: 'white' }}
                    onClick={() => { setDetailOpen(false); setImageModalProduct(selectedProduct); }}
                  >
                    <Camera size={14} /> Manage Image
                  </Button>
                  <Button style={{ background: 'linear-gradient(135deg,#1a56db,#0d2d80)', color: 'white' }}
                    onClick={() => { setDetailOpen(false); openEdit(selectedProduct); }}>
                    <Pencil size={14} /> Edit
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Hidden file input for table quick 1-click manual upload */}
      <input
        ref={quickUploadInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handleQuickFileChange}
      />

      {/* Product Image Modal (AI Detection & Generation + Manual Upload from Computer) */}
      <ProductImageModal
        open={Boolean(imageModalProduct)}
        onClose={() => setImageModalProduct(null)}
        product={imageModalProduct}
        onImageUpdated={(updated) => {
          setProducts((prev) =>
            prev.map((p) => (p._id === updated._id ? { ...p, ...updated } : p))
          );
        }}
      />

      {/* Bulk Edit Menu Items Modal (A4-sized & Mouse-Resizable) */}
      {bulkEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 backdrop-blur-xs p-3 sm:p-6">
          <div
            className="flex flex-col rounded-2xl border border-ink-200 bg-white p-4 sm:p-5 shadow-2xl"
            style={{ resize: 'both', overflow: 'hidden', width: 'min(980px, 95vw)', height: '90vh', minWidth: '540px', minHeight: '420px' }}
          >
          <div className="flex items-center justify-between border-b border-ink-200 pb-3 mb-3">
            <h2 className="text-lg font-bold text-ink-900">Bulk Edit Menu Items</h2>
            <button
              type="button"
              onClick={() => !bulkSaving && setBulkEditOpen(false)}
              className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                type="text"
                value={bulkEditSearch}
                onChange={(e) => setBulkEditSearch(e.target.value)}
                placeholder="Filter by code, name, category, or department..."
                className="w-full rounded-lg border border-ink-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-brass-400"
              />
            </div>
            <span className="text-xs font-semibold text-amber-700">
              {bulkEditRows.filter((r) => r.dirty).length} modified
            </span>
          </div>

          {bulkFeedback && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {bulkFeedback}
            </div>
          )}

          <div className="flex-1 overflow-auto rounded-lg border border-ink-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-ink-50 text-[11px] font-semibold uppercase text-ink-600 border-b border-ink-200">
                <tr>
                  <th className="px-2 py-2.5">Code</th>
                  <th className="px-2 py-2.5">Name</th>
                  <th className="px-2 py-2.5">Category</th>
                  <th className="px-2 py-2.5">Department</th>
                  <th className="px-2 py-2.5">Selling Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {(() => {
                  const categoryOptions = Array.from(
                    new Set([...DEFAULT_CHILD_CATEGORIES, ...products.map((p) => p.category).filter(Boolean)])
                  ).sort();
                  return bulkEditRows
                    .filter((r) => {
                      const q = bulkEditSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        r.code.toLowerCase().includes(q) ||
                        r.name.toLowerCase().includes(q) ||
                        r.category.toLowerCase().includes(q) ||
                        r.parentCategory.toLowerCase().includes(q)
                      );
                    })
                    .map((r) => (
                      <tr key={r._id} className={r.dirty ? 'bg-amber-50/60' : 'hover:bg-ink-50/40'}>
                        <td className="p-1.5">
                          <span className="inline-block w-24 rounded bg-ink-50 px-2 py-1.5 text-xs font-mono text-ink-600">
                            {r.code || '—'}
                          </span>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={r.name}
                            onChange={(e) => updateBulkRow(r._id, 'name', e.target.value)}
                            className="w-full min-w-[200px] rounded border border-ink-200 px-2 py-1.5 text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={r.category}
                            onChange={(e) => updateBulkRow(r._id, 'category', e.target.value)}
                            className="w-full min-w-[150px] rounded border border-ink-200 px-2 py-1.5 text-xs bg-white"
                          >
                            {!categoryOptions.includes(r.category) && r.category && (
                              <option value={r.category}>{r.category}</option>
                            )}
                            {categoryOptions.map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <select
                            value={r.parentCategory}
                            onChange={(e) => updateBulkRow(r._id, 'parentCategory', e.target.value)}
                            className="w-32 rounded border border-ink-200 px-2 py-1.5 text-xs bg-white"
                          >
                            <option value="Kitchen">Kitchen</option>
                            <option value="Bar">Bar</option>
                            <option value="Bakery">Bakery</option>
                            <option value="Other">Other</option>
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={r.sellingPrice}
                            onChange={(e) => updateBulkRow(r._id, 'sellingPrice', e.target.value)}
                            className="w-32 rounded border border-ink-200 px-2 py-1.5 text-xs"
                          />
                        </td>
                      </tr>
                    ));
                })()}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2 border-t border-ink-200 pt-3 mt-3">
            <Button variant="ghost" onClick={() => setBulkEditOpen(false)} disabled={bulkSaving}>
              Cancel
            </Button>
            <Button variant="brass" onClick={handleBulkSave} disabled={bulkSaving}>
              {bulkSaving ? 'Saving...' : 'Save All Changes'}
            </Button>
          </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Products;
