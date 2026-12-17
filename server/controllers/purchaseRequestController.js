const asyncHandler = require('express-async-handler');
const PurchaseRequest = require('../models/PurchaseRequest');
const RawMaterial = require('../models/RawMaterial');
const User = require('../models/User');
const Notification = require('../models/Notification');

const APPROVER_ROLES = ['admin', 'manager', 'operation_manager', 'owner', 'dev'];

const canApproveRequest = (user, pr) => {
  if (!user) return false;
  if (pr.assignedApprover && String(pr.assignedApprover) === String(user._id)) return true;
  return APPROVER_ROLES.includes(user.role) || Boolean(user.capabilities?.approveGoods);
};

const getPurchaseRequests = asyncHandler(async (req, res) => {
  const list = await PurchaseRequest.find({})
    .populate('items.material', 'name code unit unitCost currentStock')
    .populate('requestedBy', 'name role')
    .populate('assignedApprover', 'name role')
    .populate('approvedBy', 'name role')
    .populate('linkedPurchase', 'invoiceNumber status totalAmount')
    .sort({ createdAt: -1 })
    .lean();

  res.json(list);
});

const getApprovers = asyncHandler(async (req, res) => {
  const approvers = await User.find({
    isActive: { $ne: false },
    $or: [
      { role: { $in: APPROVER_ROLES } },
      { 'capabilities.approveGoods': true },
    ],
  })
    .select('_id name role')
    .sort({ name: 1 })
    .lean();

  res.json(approvers);
});

const createPurchaseRequest = asyncHandler(async (req, res) => {
  const { items, assignedApproverId, neededDate, reason } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Please add at least one item to request.' });
  }

  const enrichedItems = [];
  for (const it of items) {
    const mat = await RawMaterial.findById(it.material).select('name unit unitCost').lean();
    if (!mat) {
      return res.status(400).json({ message: 'Invalid raw material selected.' });
    }
    const qty = Number(it.requestedQty);
    if (!qty || qty <= 0) {
      return res.status(400).json({ message: `Requested quantity for ${mat.name} must be greater than 0.` });
    }
    enrichedItems.push({
      material: mat._id,
      materialName: mat.name,
      unit: mat.unit,
      requestedQty: qty,
      estimatedUnitCost: Number(it.estimatedUnitCost ?? mat.unitCost ?? 0) || 0,
      note: String(it.note || '').trim(),
    });
  }

  let approverDoc = null;
  if (assignedApproverId) {
    approverDoc = await User.findById(assignedApproverId).select('name').lean();
  }

  const count = await PurchaseRequest.countDocuments();
  const requestNumber = `PR-${String(count + 1).padStart(4, '0')}`;

  const pr = await PurchaseRequest.create({
    requestNumber,
    items: enrichedItems,
    requestedBy: req.user._id,
    requestedByName: req.user.name || 'Storekeeper',
    assignedApprover: approverDoc?._id || null,
    assignedApproverName: approverDoc?.name || 'Owner / Manager',
    neededDate: neededDate ? new Date(neededDate) : new Date(),
    reason: String(reason || '').trim(),
    status: 'pending',
  });

  const itemSummary = enrichedItems
    .map((i) => `${i.materialName} (${i.requestedQty} ${i.unit})`)
    .slice(0, 3)
    .join(', ');

  await Notification.create({
    type: 'purchase',
    title: `Purchase Approval Request (${requestNumber})`,
    message: `${req.user.name || 'Storekeeper'} requested permission to purchase: ${itemSummary}`,
    icon: '🛒',
    link: '/purchases',
    entityId: String(pr._id),
    voucherNo: requestNumber,
    severity: 'warning',
    targetUserId: approverDoc?._id || null,
    allowedRoles: approverDoc ? [] : APPROVER_ROLES,
    createdBy: req.user._id,
  }).catch(() => {});

  res.status(201).json(pr);
});

const approvePurchaseRequest = asyncHandler(async (req, res) => {
  const pr = await PurchaseRequest.findById(req.params.id);
  if (!pr) return res.status(404).json({ message: 'Purchase request not found.' });
  if (pr.status !== 'pending') {
    return res.status(400).json({ message: `Request is already ${pr.status}.` });
  }
  if (!canApproveRequest(req.user, pr)) {
    return res.status(403).json({ message: 'Only the assigned approver, owner, or manager can approve this request.' });
  }

  pr.status = 'approved';
  pr.approvedBy = req.user._id;
  pr.approvedByName = req.user.name || 'Manager';
  pr.approvedAt = new Date();
  pr.approvalNote = String(req.body.approvalNote || '').trim();
  await pr.save();

  await Notification.create({
    type: 'purchase',
    title: `Purchase Approved (${pr.requestNumber})`,
    message: `${req.user.name || 'Manager'} approved ${pr.requestNumber}. Purchaser may now proceed and record GRV.`,
    icon: '✅',
    link: '/purchases',
    entityId: String(pr._id),
    voucherNo: pr.requestNumber,
    severity: 'success',
    targetUserId: pr.requestedBy,
    createdBy: req.user._id,
  }).catch(() => {});

  res.json(pr);
});

const rejectPurchaseRequest = asyncHandler(async (req, res) => {
  const pr = await PurchaseRequest.findById(req.params.id);
  if (!pr) return res.status(404).json({ message: 'Purchase request not found.' });
  if (pr.status !== 'pending') {
    return res.status(400).json({ message: `Request is already ${pr.status}.` });
  }
  if (!canApproveRequest(req.user, pr)) {
    return res.status(403).json({ message: 'Only the assigned approver, owner, or manager can reject this request.' });
  }

  pr.status = 'rejected';
  pr.rejectedBy = req.user._id;
  pr.rejectedByName = req.user.name || 'Manager';
  pr.rejectedAt = new Date();
  pr.rejectedReason = String(req.body.rejectedReason || 'Rejected').trim();
  await pr.save();

  await Notification.create({
    type: 'purchase',
    title: `Purchase Rejected (${pr.requestNumber})`,
    message: `${req.user.name || 'Manager'} rejected ${pr.requestNumber}: ${pr.rejectedReason}`,
    icon: '❌',
    link: '/purchases',
    entityId: String(pr._id),
    voucherNo: pr.requestNumber,
    severity: 'error',
    targetUserId: pr.requestedBy,
    createdBy: req.user._id,
  }).catch(() => {});

  res.json(pr);
});

const markConvertedToGRV = asyncHandler(async (req, res) => {
  const pr = await PurchaseRequest.findById(req.params.id);
  if (!pr) return res.status(404).json({ message: 'Purchase request not found.' });

  pr.status = 'converted';
  if (req.body.purchaseId) pr.linkedPurchase = req.body.purchaseId;
  await pr.save();

  res.json(pr);
});

const deletePurchaseRequest = asyncHandler(async (req, res) => {
  const pr = await PurchaseRequest.findById(req.params.id);
  if (!pr) return res.status(404).json({ message: 'Purchase request not found.' });
  if (pr.status === 'converted') {
    return res.status(400).json({ message: 'Cannot delete a request already linked to a GRV.' });
  }
  await pr.deleteOne();
  res.json({ message: 'Purchase request deleted.' });
});

module.exports = {
  getPurchaseRequests,
  getApprovers,
  createPurchaseRequest,
  approvePurchaseRequest,
  rejectPurchaseRequest,
  markConvertedToGRV,
  deletePurchaseRequest,
};
