const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const {
  createSupportTicket,
  getSupportTickets,
  updateSupportTicket,
  deleteSupportTicket,
} = require('../controllers/supportController');

// Public endpoint so users on the Login page can submit questions
router.post('/', createSupportTicket);

// Admin & Dev management endpoints
router.get('/', protect, authorize('admin', 'dev'), getSupportTickets);
router.put('/:id', protect, authorize('admin', 'dev'), updateSupportTicket);
router.delete('/:id', protect, authorize('admin', 'dev'), deleteSupportTicket);

module.exports = router;
