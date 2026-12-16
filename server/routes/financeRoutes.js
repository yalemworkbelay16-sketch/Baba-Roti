const express = require('express');
const router = express.Router();
const {
  getFinanceDashboard,
  getAccounts,
  createAccount,
  updateAccount,
  createEntry,
  recordPayment,
  deleteEntry,
} = require('../controllers/financeController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/dashboard', getFinanceDashboard);
router.get('/accounts', getAccounts);
router.post('/accounts', createAccount);
router.put('/accounts/:id', updateAccount);
router.post('/entries', createEntry);
router.post('/entries/:id/pay', recordPayment);
router.delete('/entries/:id', deleteEntry);

module.exports = router;
