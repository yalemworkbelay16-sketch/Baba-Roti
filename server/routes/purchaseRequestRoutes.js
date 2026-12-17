const express = require('express');
const router = express.Router();
const {
  getPurchaseRequests,
  getApprovers,
  createPurchaseRequest,
  approvePurchaseRequest,
  rejectPurchaseRequest,
  markConvertedToGRV,
  deletePurchaseRequest,
} = require('../controllers/purchaseRequestController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/', getPurchaseRequests);
router.get('/approvers', getApprovers);
router.post('/', createPurchaseRequest);
router.post('/:id/approve', approvePurchaseRequest);
router.post('/:id/reject', rejectPurchaseRequest);
router.post('/:id/convert', markConvertedToGRV);
router.delete('/:id', deletePurchaseRequest);

module.exports = router;
