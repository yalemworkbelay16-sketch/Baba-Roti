const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getHROverview,
  getAttendance,
  upsertAttendance,
  bulkMarkAttendance,
  getLeaves,
  createLeave,
  reviewLeave,
  deleteLeave,
  getPayroll,
  generateMonthlyPayroll,
  updatePayroll,
  deletePayroll,
  getPublicPayslip,
} = require('../controllers/hrController');

// Public QR-scan electronic payslip route
router.get('/payslip/:id', getPublicPayslip);

router.use(protect);

router.get('/overview', getHROverview);

router.get('/attendance', getAttendance);
router.post('/attendance', upsertAttendance);
router.post('/attendance/bulk', bulkMarkAttendance);

router.get('/leaves', getLeaves);
router.post('/leaves', createLeave);
router.put('/leaves/:id', reviewLeave);
router.delete('/leaves/:id', deleteLeave);

router.get('/payroll', getPayroll);
router.post('/payroll/generate', generateMonthlyPayroll);
router.put('/payroll/:id', updatePayroll);
router.delete('/payroll/:id', deletePayroll);

module.exports = router;
