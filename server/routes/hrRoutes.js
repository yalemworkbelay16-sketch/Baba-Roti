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
  getEmployeeLeaveBalance,
  getPayroll,
  generateMonthlyPayroll,
  updatePayroll,
  deletePayroll,
  getPublicPayslip,
  getOrgUnits,
  createOrgUnit,
  deleteOrgUnit,
  getHRRecords,
  createHRRecord,
  deleteHRRecord,
  getMyHRStatus,
  selfCheckIn,
  selfCheckOut,
} = require('../controllers/hrController');

// Public QR-scan electronic payslip route
router.get('/payslip/:id', getPublicPayslip);

router.use(protect);

router.get('/overview', getHROverview);

router.get('/my-status', getMyHRStatus);
router.post('/self-checkin', selfCheckIn);
router.post('/self-checkout', selfCheckOut);

router.get('/attendance', getAttendance);
router.post('/attendance', upsertAttendance);
router.post('/attendance/bulk', bulkMarkAttendance);

router.get('/leaves', getLeaves);
router.get('/leave-balance/:employeeId', getEmployeeLeaveBalance);
router.post('/leaves', createLeave);
router.put('/leaves/:id', reviewLeave);
router.delete('/leaves/:id', deleteLeave);

router.get('/payroll', getPayroll);
router.post('/payroll/generate', generateMonthlyPayroll);
router.put('/payroll/:id', updatePayroll);
router.delete('/payroll/:id', deletePayroll);

router.get('/org-units', getOrgUnits);
router.post('/org-units', createOrgUnit);
router.delete('/org-units/:id', deleteOrgUnit);

router.get('/records', getHRRecords);
router.post('/records', createHRRecord);
router.delete('/records/:id', deleteHRRecord);

module.exports = router;
