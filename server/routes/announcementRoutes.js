const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getStaffOptions,
  getChatStaffDirectory,
  getPortalAnnouncements,
  getPendingEnforcement,
  createAnnouncement,
  updateAnnouncement,
  addAnnouncementReply,
  deleteAnnouncementReply,
  acknowledgeAnnouncement,
  deleteAnnouncement,
} = require('../controllers/announcementController');

router.use(protect);

router.get('/staff-options', getStaffOptions);
router.get('/chat-staff', getChatStaffDirectory);
router.get('/portal', getPortalAnnouncements);
router.get('/pending-enforcement', getPendingEnforcement);
router.post('/', createAnnouncement);
router.put('/:id', updateAnnouncement);
router.post('/:id/reply', addAnnouncementReply);
router.delete('/:id/reply/:replyId', deleteAnnouncementReply);
router.post('/:id/acknowledge', acknowledgeAnnouncement);
router.delete('/:id', deleteAnnouncement);

module.exports = router;
