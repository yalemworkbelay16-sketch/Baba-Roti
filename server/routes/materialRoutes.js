const express = require('express');
const multer = require('multer');
const router = express.Router();
const {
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
} = require('../controllers/materialController');
const { protect, authorize } = require('../middleware/authMiddleware');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max
});

const handleUpload = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Error processing uploaded file.' });
    }
    next();
  });
};

router.use(protect);

// Excel import/export/template (before /:id to avoid conflict)
router.get('/export/excel', authorize('admin', 'manager'), exportMaterialsExcel);
router.get('/template/excel', authorize('admin', 'manager', 'storekeeper', 'supervisor'), exportMaterialTemplate);
router.post('/import/excel', authorize('admin', 'manager', 'storekeeper', 'supervisor'), handleUpload, importMaterialsExcel);

// Bulk + restore (before /:id)
router.put('/bulk-update', authorize('admin', 'manager', 'operation_manager', 'executive_chef', 'dev'), bulkUpdateMaterials);
router.delete('/bulk', authorize('admin', 'manager'), bulkDeleteMaterials);
router.post('/:id/restore', authorize('admin', 'manager'), restoreMaterial);
router.delete('/:id/permanent', authorize('admin'), permanentDeleteMaterial);

router.get('/', getMaterials);
router.get('/:id', getMaterialById);
router.post('/', authorize('admin', 'manager', 'operation_manager', 'executive_chef', 'supervisor'), createMaterial);
router.put('/:id', authorize('admin', 'manager', 'operation_manager', 'executive_chef', 'supervisor'), updateMaterial);
router.delete('/:id', authorize('admin'), deleteMaterial);

module.exports = router;
