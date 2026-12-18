const asyncHandler = require('express-async-handler');
const bcrypt = require('bcryptjs');
const PurchaseRequest = require('../models/PurchaseRequest');
const RawMaterial = require('../models/RawMaterial');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { sendToOne, sendTelegram, HOTEL } = require('../utils/telegramNotifier');

const APPROVER_ROLES = ['admin', 'manager', 'operation_manager', 'owner', 'dev'];

const escapeHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const verifyUserPassword = async (userId, password) => {
  if (!password) return null;
  const user = await User.findById(userId).select('+password');
  if (!user || !user.password) return null;
  const ok = await bcrypt.compare(String(password), user.password);
  return ok ? user : null;
};

const getAssignedIds = (pr) => {
  const ids = new Set();
  if (Array.isArray(pr.assignedApprovers)) {
    for (const id of pr.assignedApprovers) {
      if (id) ids.add(String(id._id || id));
    }
  }
  if (pr.assignedApprover) {
    ids.add(String(pr.assignedApprover._id || pr.assignedApprover));
  }
  return Array.from(ids);
};

// Strict check: if specific approvers (1 or 2) are assigned, ONLY those assigned users can approve/reject.
const canApproveRequest = (user, pr) => {
  if (!user) return false;
  const assignedIds = getAssignedIds(pr);
  if (assignedIds.length > 0) {
    return assignedIds.includes(String(user._id));
  }
  return APPROVER_ROLES.includes(user.role) || Boolean(user.capabilities?.approveGoods);
};

const generateNextRequestNumber = async () => {
  const existing = await PurchaseRequest.find({}, { requestNumber: 1 }).lean();
  let maxNum = 0;
  const used = new Set();
  for (const doc of existing) {
    const numStr = String(doc.requestNumber || '').trim().toUpperCase();
    if (numStr) used.add(numStr);
    const match = numStr.match(/^PR-(\d+)$/);
    if (match) {
      maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
  }
  let next = maxNum + 1;
  let candidate = `PR-${String(next).padStart(4, '0')}`;
  while (used.has(candidate)) {
    next += 1;
    candidate = `PR-${String(next).padStart(4, '0')}`;
  }
  return candidate;
};

const getPurchaseRequests = asyncHandler(async (req, res) => {
  const list = await PurchaseRequest.find({})
    .populate('items.material', 'name code unit unitCost currentStock')
    .populate('requestedBy', 'name role')
    .populate('assignedApprover', 'name role')
    .populate('assignedApprovers', 'name role')
    .populate('approvedBy', 'name role')
    .populate('linkedPurchase', 'invoiceNumber status totalAmount')
    .populate('linkedTransactions.transaction', 'voucherNo voucherType status totalAmount date')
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
  const { items, assignedApproverId, assignedApproverIds, neededDate, reason } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Please add at least one item to request.' });
  }

  // Collect up to 2 unique assigned approver IDs
  const rawApproverIds = [];
  if (Array.isArray(assignedApproverIds)) {
    for (const id of assignedApproverIds) {
      if (id && !rawApproverIds.includes(String(id))) rawApproverIds.push(String(id));
    }
  }
  if (assignedApproverId && !rawApproverIds.includes(String(assignedApproverId))) {
    rawApproverIds.unshift(String(assignedApproverId));
  }
  const finalApproverIds = rawApproverIds.slice(0, 2);

  if (finalApproverIds.length === 0) {
    return res.status(400).json({ message: 'Please assign at least one approver (Owner / Manager).' });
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

  const approverDocs = await User.find({ _id: { $in: finalApproverIds } })
    .select('_id name role telegramChatId')
    .lean();

  if (approverDocs.length === 0) {
    return res.status(400).json({ message: 'Selected approver account(s) not found.' });
  }

  const approverNames = approverDocs.map((a) => a.name).join(' / ');

  let pr = null;
  let requestNumber = '';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    requestNumber = await generateNextRequestNumber();
    try {
      pr = await PurchaseRequest.create({
        requestNumber,
        items: enrichedItems,
        requestedBy: req.user._id,
        requestedByName: req.user.name || 'Storekeeper',
        assignedApprover: approverDocs[0]._id,
        assignedApprovers: approverDocs.map((a) => a._id),
        assignedApproverName: approverNames,
        neededDate: neededDate ? new Date(neededDate) : new Date(),
        reason: String(reason || '').trim(),
        status: 'pending',
      });
      break;
    } catch (err) {
      const isDuplicateKey = err?.code === 11000 && String(err?.message || '').includes('requestNumber');
      if (!isDuplicateKey || attempt === 4) {
        throw err;
      }
    }
  }

  const itemSummary = enrichedItems
    .map((i) => `${i.materialName} (${i.requestedQty} ${i.unit})`)
    .slice(0, 3)
    .join(', ');

  await Notification.create({
    type: 'purchase',
    title: `Purchase Approval Request (${requestNumber})`,
    message: `${req.user.name || 'Storekeeper'} assigned ${approverNames} to approve: ${itemSummary}`,
    icon: '🛒',
    link: '/purchases',
    entityId: String(pr._id),
    voucherNo: requestNumber,
    severity: 'warning',
    targetUserId: approverDocs[0]._id,
    targetUserIds: approverDocs.map((a) => a._id),
    createdBy: req.user._id,
  }).catch(() => {});

  // Send attractive Telegram message to ALL assigned approvers + Admin/Dev copy
  try {
    const itemsBlock = enrichedItems
      .map((i) => `  • <b>${escapeHtml(i.materialName)}</b> — <code>${i.requestedQty} ${escapeHtml(i.unit)}</code>`)
      .join('\n');
    const neededStr = pr.neededDate ? new Date(pr.neededDate).toLocaleDateString() : 'Today';
    const tgText = [
      `🛒 <b>${escapeHtml(HOTEL.toUpperCase())} — PURCHASE APPROVAL REQUEST</b>`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `📋 <b>Request No:</b> <code>${escapeHtml(requestNumber)}</code>`,
      `👤 <b>Requested By:</b> ${escapeHtml(pr.requestedByName)}`,
      `🧑‍💼 <b>Assigned Approver(s):</b> ${escapeHtml(approverNames)}`,
      `📅 <b>Needed By:</b> ${escapeHtml(neededStr)}`,
      ``,
      `📦 <b>Requested Items:</b>`,
      itemsBlock,
      pr.reason ? `\n📝 <b>Reason:</b> ${escapeHtml(pr.reason)}` : '',
      `━━━━━━━━━━━━━━━━━━━━━`,
      `🔐 <i>Password verification required — only assigned approver(s) can approve.</i>`,
      `👉 Open <b>Baba Roti System → Stock &amp; Movements → Purchase Approval</b> to enter your password and <b>Approve</b>.`,
    ]
      .filter((line) => line !== '')
      .join('\n');

    const sentChats = new Set();
    for (const appDoc of approverDocs) {
      const cid = String(appDoc.telegramChatId || '').trim();
      if (cid && !sentChats.has(cid)) {
        await sendToOne(cid, tgText);
        sentChats.add(cid);
      }
    }
    await sendTelegram(tgText, { adminAndDevOnly: true });
  } catch (tgErr) {
    console.warn('[Telegram] Purchase request notify error:', tgErr.message);
  }

  res.status(201).json(pr);
});

const approvePurchaseRequest = asyncHandler(async (req, res) => {
  const { password, approvalNote } = req.body;
  if (!password) {
    return res.status(400).json({ message: 'Please enter your account password to approve this purchase request.' });
  }

  const pr = await PurchaseRequest.findById(req.params.id);
  if (!pr) return res.status(404).json({ message: 'Purchase request not found.' });
  if (pr.status !== 'pending') {
    return res.status(400).json({ message: `Request is already ${pr.status}.` });
  }
  if (!canApproveRequest(req.user, pr)) {
    return res.status(403).json({
      message: `Access denied. Only the assigned approver(s) (${pr.assignedApproverName || 'Assigned Person'}) can approve this request.`,
    });
  }

  const verifiedUser = await verifyUserPassword(req.user._id, password);
  if (!verifiedUser) {
    return res.status(401).json({ message: 'Incorrect password. Approval not authorized.' });
  }

  pr.status = 'approved';
  pr.approvedBy = req.user._id;
  pr.approvedByName = req.user.name || 'Manager';
  pr.approvedAt = new Date();
  pr.approvalNote = String(approvalNote || '').trim();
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

  try {
    const itemsBlock = (pr.items || [])
      .map((i) => `  • <b>${escapeHtml(i.materialName)}</b> — <code>${i.requestedQty} ${escapeHtml(i.unit)}</code>`)
      .join('\n');
    const tgText = [
      `✅ <b>${escapeHtml(HOTEL.toUpperCase())} — PURCHASE APPROVED</b>`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `📋 <b>Request No:</b> <code>${escapeHtml(pr.requestNumber)}</code>`,
      `👤 <b>Requested By:</b> ${escapeHtml(pr.requestedByName)}`,
      `✔️ <b>Approved By:</b> ${escapeHtml(pr.approvedByName)}`,
      ``,
      `📦 <b>Approved Items:</b>`,
      itemsBlock,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `🚀 <i>Ready to buy! After purchasing, record via Cash GRV, Credit GRV, or Fresh Bazaar Receiving.</i>`,
    ].join('\n');

    const reqUser = await User.findById(pr.requestedBy).select('telegramChatId').lean();
    if (reqUser?.telegramChatId) {
      await sendToOne(String(reqUser.telegramChatId).trim(), tgText);
    }
    await sendTelegram(tgText, { adminAndDevOnly: true });
  } catch (tgErr) {
    console.warn('[Telegram] Purchase approve notify error:', tgErr.message);
  }

  res.json(pr);
});

const rejectPurchaseRequest = asyncHandler(async (req, res) => {
  const { password, rejectedReason } = req.body;
  if (!password) {
    return res.status(400).json({ message: 'Please enter your account password to reject this purchase request.' });
  }

  const pr = await PurchaseRequest.findById(req.params.id);
  if (!pr) return res.status(404).json({ message: 'Purchase request not found.' });
  if (pr.status !== 'pending') {
    return res.status(400).json({ message: `Request is already ${pr.status}.` });
  }
  if (!canApproveRequest(req.user, pr)) {
    return res.status(403).json({
      message: `Access denied. Only the assigned approver(s) (${pr.assignedApproverName || 'Assigned Person'}) can reject this request.`,
    });
  }

  const verifiedUser = await verifyUserPassword(req.user._id, password);
  if (!verifiedUser) {
    return res.status(401).json({ message: 'Incorrect password. Rejection not authorized.' });
  }

  pr.status = 'rejected';
  pr.rejectedBy = req.user._id;
  pr.rejectedByName = req.user.name || 'Manager';
  pr.rejectedAt = new Date();
  pr.rejectedReason = String(rejectedReason || 'Rejected').trim();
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

  try {
    const tgText = [
      `❌ <b>${escapeHtml(HOTEL.toUpperCase())} — PURCHASE REJECTED</b>`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `📋 <b>Request No:</b> <code>${escapeHtml(pr.requestNumber)}</code>`,
      `👤 <b>Requested By:</b> ${escapeHtml(pr.requestedByName)}`,
      `✖️ <b>Rejected By:</b> ${escapeHtml(pr.rejectedByName)}`,
      `📝 <b>Reason:</b> ${escapeHtml(pr.rejectedReason)}`,
    ].join('\n');

    const reqUser = await User.findById(pr.requestedBy).select('telegramChatId').lean();
    if (reqUser?.telegramChatId) {
      await sendToOne(String(reqUser.telegramChatId).trim(), tgText);
    }
    await sendTelegram(tgText, { adminAndDevOnly: true });
  } catch (tgErr) {
    console.warn('[Telegram] Purchase reject notify error:', tgErr.message);
  }

  res.json(pr);
});

const markConvertedToGRV = asyncHandler(async (req, res) => {
  const pr = await PurchaseRequest.findById(req.params.id);
  if (!pr) return res.status(404).json({ message: 'Purchase request not found.' });
  if (pr.status !== 'approved' && pr.status !== 'converted') {
    return res.status(400).json({ message: `Cannot link GRV when request status is "${pr.status}".` });
  }

  pr.status = 'converted';
  if (req.body.purchaseId) {
    pr.linkedPurchase = req.body.purchaseId;
    const hasPurchase = (pr.linkedPurchases || []).some((id) => String(id) === String(req.body.purchaseId));
    if (!hasPurchase) {
      pr.linkedPurchases = [...(pr.linkedPurchases || []), req.body.purchaseId];
    }
  }
  if (req.body.transactionId || req.body.voucherNo || req.body.voucherType) {
    const txnId = req.body.transactionId || null;
    const alreadyLinked = txnId
      ? (pr.linkedTransactions || []).some((entry) => String(entry.transaction) === String(txnId))
      : false;
    if (!alreadyLinked) {
      pr.linkedTransactions = [
        ...(pr.linkedTransactions || []),
        {
          transaction: txnId,
          voucherType: String(req.body.voucherType || '').trim(),
          voucherNo: String(req.body.voucherNo || '').trim(),
          recordedAt: new Date(),
          recordedBy: req.user?._id || null,
          recordedByName: req.user?.name || '',
        },
      ];
    }
  }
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
