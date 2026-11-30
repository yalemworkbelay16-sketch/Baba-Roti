const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getStaffOptions,
  getPortalAnnouncements,
  getPendingEnforcement,
  createAnnouncement,
  updateAnnouncement,
  acknowledgeAnnouncement,
  deleteAnnouncement,
} = require('../controllers/announcementController');

router.use(protect);

router.get('/staff-options', getStaffOptions);
router.get('/portal', getPortalAnnouncements);
router.get('/pending-enforcement', getPendingEnforcement);
router.post('/', createAnnouncement);
router.put('/:id', updateAnnouncement);
router.post('/:id/acknowledge', acknowledgeAnnouncement);
router.delete('/:id', deleteAnnouncement);

module.exports = router;
