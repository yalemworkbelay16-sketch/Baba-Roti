const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const {
  createSupportTicket,
  lookupSupportTickets,
  userReplySupportTicket,
  getSupportTickets,
  updateSupportTicket,
  deleteSupportTicket,
} = require('../controllers/supportController');

// Public routes (Login page Contact Support & Chat)
router.post('/', createSupportTicket);
router.get('/lookup', lookupSupportTickets);
router.post('/:id/reply', userReplySupportTicket);

// Admin & Dev inbox routes
router.get('/', protect, authorize('admin', 'dev'), getSupportTickets);
router.put('/:id', protect, authorize('admin', 'dev'), updateSupportTicket);
router.delete('/:id', protect, authorize('admin', 'dev'), deleteSupportTicket);

module.exports = router;
