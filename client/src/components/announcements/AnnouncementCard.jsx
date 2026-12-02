import React, { useState, useRef, useEffect } from 'react';
import {
  Megaphone, AlertOctagon, AlertTriangle, CheckCircle2, Users, UserCheck,
  AtSign, Pin, ShieldAlert, Clock, Check, Pencil, Trash2, Power, ChevronDown, ChevronUp,
  MessageSquare, Send, CornerDownRight, X, Paperclip, Loader2, ThumbsUp, Forward, Search,
  Award, Star, Printer, HelpCircle, Activity, BarChart3,
} from 'lucide-react';
import api from '../../api/axios';
import { getLocalDateKey, shiftDateKey } from '../../utils/dateTime';
import PortalMediaGallery from './PortalMediaGallery';
import A4CertificateModal from './A4CertificateModal';
export const PRIORITY_CONFIG = {
  urgent: {
    key: 'urgent',
    label: 'Urgent',
    badgeCls: 'bg-red-600 text-white border-red-700 shadow-xs',
    cardCls:
      'border-2 border-red-500 bg-gradient-to-br from-red-50/90 via-white to-rose-50/70 dark:from-[#1f0b12] dark:via-[#120b15] dark:to-[#1a0a10] shadow-[0_6px_24px_-6px_rgba(239,68,68,0.28)]',
    accentBarCls: 'bg-red-500',
    iconBgCls: 'bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-400',
    titleCls: 'text-red-950 dark:text-red-100',
    icon: AlertOctagon,
    dotCls: 'bg-red-500',
  },
  medium: {
    key: 'medium',
    label: 'Medium',
    badgeCls: 'bg-amber-400 text-amber-950 border-amber-500 shadow-xs',
    cardCls:
      'border-2 border-amber-400 bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/70 dark:from-[#1b1507] dark:via-[#111424] dark:to-[#181308] shadow-[0_6px_24px_-6px_rgba(245,158,11,0.25)]',
    accentBarCls: 'bg-amber-400',
    iconBgCls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    titleCls: 'text-amber-950 dark:text-amber-100',
    icon: AlertTriangle,
    dotCls: 'bg-amber-400',
  },
  normal: {
    key: 'normal',
    label: 'Normal',
    badgeCls: 'bg-emerald-600 text-white border-emerald-700 shadow-xs',
    cardCls:
      'border-2 border-emerald-500 bg-gradient-to-br from-emerald-50/90 via-white to-green-50/70 dark:from-[#071a13] dark:via-[#0b1623] dark:to-[#071913] shadow-[0_6px_24px_-6px_rgba(16,185,129,0.22)]',
    accentBarCls: 'bg-emerald-500',
    iconBgCls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    titleCls: 'text-emerald-950 dark:text-emerald-100',
    icon: Megaphone,
    dotCls: 'bg-emerald-500',
  },
};

export const QUESTION_MOODS = {
  curious: {
    key: 'curious',
    emoji: '🤔',
    label: 'Quick Question',
    tagline: 'Curious or need info',
    cardCls:
      'border-2 border-sky-400/90 bg-gradient-to-br from-sky-50 via-white to-indigo-50/75 dark:from-[#0a182e] dark:via-[#0d1633] dark:to-[#111535] shadow-[0_8px_28px_-6px_rgba(56,189,248,0.28)]',
    accentBarCls: 'bg-gradient-to-b from-sky-400 via-blue-500 to-indigo-500',
    iconBgCls: 'bg-gradient-to-br from-sky-400 to-indigo-600 text-white shadow-sm',
    titleCls: 'text-sky-950 dark:text-sky-100',
    badgeCls: 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white border-sky-400 shadow-xs',
    activeOptionCls:
      'border-2 border-sky-500 bg-gradient-to-br from-sky-50 to-indigo-50 dark:from-sky-950/60 dark:to-indigo-950/60 text-sky-900 dark:text-sky-100 shadow-md ring-2 ring-sky-400/30',
  },
  stuck: {
    key: 'stuck',
    emoji: '🆘',
    label: 'Need Help',
    tagline: 'Urgent guidance needed',
    cardCls:
      'border-2 border-rose-400/90 bg-gradient-to-br from-rose-50 via-white to-orange-50/75 dark:from-[#260c17] dark:via-[#160f20] dark:to-[#221108] shadow-[0_8px_28px_-6px_rgba(244,63,94,0.28)]',
    accentBarCls: 'bg-gradient-to-b from-rose-500 via-pink-500 to-orange-500',
    iconBgCls: 'bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-sm',
    titleCls: 'text-rose-950 dark:text-rose-100',
    badgeCls: 'bg-gradient-to-r from-rose-500 to-orange-500 text-white border-rose-400 shadow-xs',
    activeOptionCls:
      'border-2 border-rose-500 bg-gradient-to-br from-rose-50 to-orange-50 dark:from-rose-950/60 dark:to-orange-950/60 text-rose-900 dark:text-rose-100 shadow-md ring-2 ring-rose-400/30',
  },
  bug: {
    key: 'bug',
    emoji: '🐞',
    label: 'System Issue',
    tagline: 'Report error or bug',
    cardCls:
      'border-2 border-amber-400/95 bg-gradient-to-br from-amber-50 via-white to-rose-50/55 dark:from-[#231507] dark:via-[#161322] dark:to-[#200d10] shadow-[0_8px_28px_-6px_rgba(245,158,11,0.3)]',
    accentBarCls: 'bg-gradient-to-b from-amber-400 via-orange-500 to-rose-500',
    iconBgCls: 'bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-sm',
    titleCls: 'text-amber-950 dark:text-amber-100',
    badgeCls: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-amber-400 shadow-xs',
    activeOptionCls:
      'border-2 border-amber-500 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/60 dark:to-orange-950/60 text-amber-900 dark:text-amber-100 shadow-md ring-2 ring-amber-400/30',
  },
  idea: {
    key: 'idea',
    emoji: '💡',
    label: 'Idea / Tip',
    tagline: 'Share an improvement',
    cardCls:
      'border-2 border-emerald-400/90 bg-gradient-to-br from-emerald-50 via-white to-teal-50/75 dark:from-[#071d16] dark:via-[#0b1824] dark:to-[#071b1c] shadow-[0_8px_28px_-6px_rgba(16,185,129,0.28)]',
    accentBarCls: 'bg-gradient-to-b from-emerald-400 via-teal-500 to-cyan-500',
    iconBgCls: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm',
    titleCls: 'text-emerald-950 dark:text-emerald-100',
    badgeCls: 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-emerald-400 shadow-xs',
    activeOptionCls:
      'border-2 border-emerald-500 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-teal-950/60 text-emerald-900 dark:text-emerald-100 shadow-md ring-2 ring-emerald-400/30',
  },
  support: {
    key: 'support',
    emoji: '🙏',
    label: 'IT Support',
    tagline: 'Setup or access request',
    cardCls:
      'border-2 border-violet-400/90 bg-gradient-to-br from-violet-50 via-white to-fuchsia-50/75 dark:from-[#1b0e2e] dark:via-[#111533] dark:to-[#220e29] shadow-[0_8px_28px_-6px_rgba(139,92,246,0.3)]',
    accentBarCls: 'bg-gradient-to-b from-violet-500 via-purple-500 to-fuchsia-500',
    iconBgCls: 'bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-sm',
    titleCls: 'text-violet-950 dark:text-violet-100',
    badgeCls: 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-violet-400 shadow-xs',
    activeOptionCls:
      'border-2 border-violet-500 bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-violet-950/60 dark:to-fuchsia-950/60 text-violet-900 dark:text-violet-100 shadow-md ring-2 ring-violet-400/30',
  },
};
export function formatAnnouncementTimestamp(dateStr) {
  if (!dateStr) return 'Today';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'Today';
  const todayKey = getLocalDateKey(new Date());
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const itemKey = getLocalDateKey(d);
  const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (itemKey === todayKey) return `Today · ${timePart}`;
  if (itemKey === yesterdayKey) return `Yesterday · ${timePart}`;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${timePart}`;
}
export function renderMessageWithMentions(message, mentions = []) {
  const text = String(message || '');
  const names = (mentions || [])
    .map((m) => String(m?.name || '').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const mentionPattern = escaped.length
    ? `@(?:${escaped.join('|')})|@[A-Za-z][A-Za-z0-9_.-]*`
    : '@[A-Za-z][A-Za-z0-9_.-]*';
  const regex = new RegExp(`(\\*\\*[^*]+\\*\\*|${mentionPattern})`, 'gi');

  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-extrabold text-ink-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('@')) {
      return (
        <span
          key={idx}
          className="inline-flex items-center rounded-md bg-blue-600/15 dark:bg-blue-400/20 px-1.5 py-0.5 font-bold text-blue-700 dark:text-blue-300 mx-0.5"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}
export default function AnnouncementCard({
  announcement,
  currentUserId,
  canManage = false,
  compact = false,
  allowReply = false,
  defaultRepliesOpen = false,
  highlighted = false,
  onAcknowledge,
  acknowledgingId = null,
  onAnnouncementUpdated,
  onEdit,
  onDelete,
  onToggleActive,
  onTogglePin,
  onToggleQuestionStatus,
}) {
  const [showReceipts, setShowReceipts] = useState(false);
  const [repliesOpen, setRepliesOpen] = useState(defaultRepliesOpen);
  const [replyText, setReplyText] = useState('');
  const [replyAttachments, setReplyAttachments] = useState([]);
  const [replyUploading, setReplyUploading] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [replySending, setReplySending] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [chatStaff, setChatStaff] = useState([]);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [forwardSearch, setForwardSearch] = useState('');
  const [forwardSelected, setForwardSelected] = useState([]);
  const [forwardNote, setForwardNote] = useState('');
  const [forwarding, setForwarding] = useState(false);
  const [forwardSuccess, setForwardSuccess] = useState('');
  const [forwardError, setForwardError] = useState('');
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [resolutionPanel, setResolutionPanel] = useState(false);
  const [pendingReason, setPendingReason] = useState('');
  const [resolutionSaving, setResolutionSaving] = useState(false);
  const replyInputRef = useRef(null);
  const replyFileRef = useRef(null);
  const reactBoxRef = useRef(null);

  const isAppreciation = announcement?.category === 'appreciation';
  const isQuestion = announcement?.category === 'question';
  const isActivityReminder = announcement?.category === 'activity_reminder';
  const isWeeklyDigest = announcement?.category === 'weekly_digest';
  const qMood = QUESTION_MOODS[announcement?.questionMood] || QUESTION_MOODS.curious;
  const cfg = PRIORITY_CONFIG[announcement?.priority] || PRIORITY_CONFIG.normal;
  const PriorityIcon = isAppreciation ? Award : isQuestion ? HelpCircle : isActivityReminder ? Activity : isWeeklyDigest ? BarChart3 : cfg.icon;
  const cardThemeCls = isAppreciation
    ? 'border-2 border-amber-400 bg-gradient-to-br from-amber-50 via-yellow-50/75 to-emerald-50/55 dark:from-[#261a05] dark:via-[#12162e] dark:to-[#061c17] shadow-[0_8px_28px_-6px_rgba(245,158,11,0.38)]'
    : isQuestion
      ? qMood.cardCls
      : isActivityReminder
        ? 'border-2 border-cyan-400 bg-gradient-to-br from-cyan-50 via-sky-50/80 to-indigo-50/70 dark:from-[#062030] dark:via-[#0b1838] dark:to-[#131336] shadow-[0_8px_28px_-6px_rgba(6,182,212,0.32)]'
        : isWeeklyDigest
          ? 'border-2 border-emerald-400 bg-gradient-to-br from-emerald-50 via-teal-50/70 to-indigo-50/70 dark:from-[#062218] dark:via-[#081a32] dark:to-[#121338] shadow-[0_8px_28px_-6px_rgba(16,185,129,0.30)]'
          : cfg.cardCls;
  const accentBarCls = isAppreciation
    ? 'bg-gradient-to-b from-amber-400 via-yellow-500 to-emerald-500'
    : isQuestion
      ? qMood.accentBarCls
      : isActivityReminder
        ? 'bg-gradient-to-b from-cyan-400 via-sky-500 to-indigo-500'
        : isWeeklyDigest
          ? 'bg-gradient-to-b from-emerald-400 via-teal-500 to-indigo-500'
          : cfg.accentBarCls;
  const iconBgCls = isAppreciation
    ? 'bg-gradient-to-br from-amber-400 to-yellow-500 text-amber-950 shadow-sm'
    : isQuestion
      ? qMood.iconBgCls
      : isActivityReminder
        ? 'bg-gradient-to-br from-cyan-500 to-indigo-600 text-white shadow-sm'
        : isWeeklyDigest
          ? 'bg-gradient-to-br from-emerald-500 to-indigo-600 text-white shadow-sm'
          : cfg.iconBgCls;
  const titleCls = isAppreciation
    ? 'text-amber-950 dark:text-amber-100'
    : isQuestion
      ? qMood.titleCls
      : isActivityReminder
        ? 'text-cyan-950 dark:text-cyan-100'
        : isWeeklyDigest
          ? 'text-emerald-950 dark:text-emerald-100'
          : cfg.titleCls;

  const uid = String(currentUserId || '');
  const isAuthor = Boolean(
    uid &&
    announcement?.postedBy &&
    String(announcement.postedBy?._id || announcement.postedBy) === uid
  );
  const isAck = Boolean(
    announcement?.isAcknowledged ||
    (announcement?.acknowledgedBy || []).some((a) => String(a.user?._id || a.user) === uid)
  );
  const isMentionedMe = Boolean(
    announcement?.isMentioned ||
    (announcement?.mentions || []).some((m) => String(m?._id || m) === uid)
  );
  const isHonoreeMe = Boolean(
    announcement?.isHonoree ||
    (announcement?.honorees || []).some((h) => String(h?._id || h) === uid)
  );
  const isTargetedMe = Boolean(
    announcement?.isTargeted ||
    (announcement?.audienceType === 'specific' &&
      (announcement?.targetUsers || []).some((t) => String(t?._id || t) === uid))
  );
  const needsAck = Boolean(announcement?.requireAcknowledge || announcement?.priority === 'urgent');
  const posterLabel =
    announcement?.postedByName ||
    announcement?.postedBy?.name ||
    (announcement?.postedByRole === 'dev' ? 'System Developer' : 'System Administrator');

  const targets = announcement?.targetUsers || [];
  const mentions = announcement?.mentions || [];
  const honorees = announcement?.honorees || [];
  const receipts = announcement?.acknowledgedBy || [];
  const reactions = announcement?.reactions || [];
  const forwards = announcement?.forwards || [];
  const replies = announcement?.replies || [];
  const isPreview = announcement?._id === 'preview';

  const myReaction = reactions.find((r) => String(r.user?._id || r.user) === uid);
  const forwardedToMe = forwards.filter((f) =>
    (f.toUsers || []).some((id) => String(id?._id || id) === uid)
  );
  const latestForwardToMe = forwardedToMe[forwardedToMe.length - 1] || null;

  const reactionSummary = React.useMemo(() => {
    const map = {};
    reactions.forEach((r) => {
      const e = r.emoji || '👍';
      if (!map[e]) map[e] = { emoji: e, count: 0, names: [] };
      map[e].count += 1;
      if (r.userName) map[e].names.push(r.userName);
    });
    return Object.values(map);
  }, [reactions]);

  // Close reaction picker on outside click
  useEffect(() => {
    const handler = (e) => {
      if (reactBoxRef.current && !reactBoxRef.current.contains(e.target)) {
        setReactionPickerOpen(false);
      }
    };
    if (reactionPickerOpen) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [reactionPickerOpen]);

  // Lazily load lightweight staff directory when reply chat or forward drawer opens
  useEffect(() => {
    if ((!repliesOpen && !forwardOpen) || isPreview || chatStaff.length > 0) return;
    api.get('/announcements/chat-staff')
      .then((res) => setChatStaff(Array.isArray(res.data) ? res.data : []))
      .catch(() => { });
  }, [repliesOpen, forwardOpen, isPreview, chatStaff.length]);

  const handleReplyInputChange = (val) => {
    setReplyText(val);
    const pos = replyInputRef.current?.selectionStart ?? val.length;
    const before = val.slice(0, pos);
    const match = before.match(/(?:^|\s)@([A-Za-z0-9_ ]{0,25})$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  };

  const insertReplyMention = (staff) => {
    const val = replyText;
    const pos = replyInputRef.current?.selectionStart ?? val.length;
    const before = val.slice(0, pos);
    const after = val.slice(pos);
    const replaced = before.replace(/@([A-Za-z0-9_ ]{0,25})$/, `@${staff.name} `);
    setReplyText(`${replaced}${after}`);
    setMentionQuery(null);
    setTimeout(() => replyInputRef.current?.focus(), 0);
  };

  const mentionMatches =
    mentionQuery !== null
      ? chatStaff.filter((s) => s.name.toLowerCase().includes(mentionQuery)).slice(0, 5)
      : [];

  const handleReplyFileUpload = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setReplyUploading(true);
    setReplyError('');
    try {
      const formData = new FormData();
      Array.from(fileList).forEach((f) => formData.append('files', f));
      const res = await api.post('/upload/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (Array.isArray(res.data?.files)) {
        setReplyAttachments((prev) => [...prev, ...res.data.files]);
      }
    } catch (err) {
      setReplyError(err.response?.data?.message || 'Could not upload attachment.');
    } finally {
      setReplyUploading(false);
      if (replyFileRef.current) replyFileRef.current.value = '';
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if ((!replyText.trim() && replyAttachments.length === 0) || isPreview) return;
    setReplySending(true);
    setReplyError('');
    try {
      const res = await api.post(`/announcements/${announcement._id}/reply`, {
        message: replyText.trim(),
        attachments: replyAttachments,
        replyTo: replyingTo?._id || null,
        replyToName: replyingTo?.userName || '',
      });
      setReplyText('');
      setReplyAttachments([]);
      setReplyingTo(null);
      setMentionQuery(null);
      if (onAnnouncementUpdated && res.data) onAnnouncementUpdated(res.data);
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } catch (err) {
      setReplyError(err.response?.data?.message || 'Could not send reply.');
    } finally {
      setReplySending(false);
    }
  };

  const handleDeleteReply = async (replyId) => {
    try {
      const res = await api.delete(`/announcements/${announcement._id}/reply/${replyId}`);
      if (onAnnouncementUpdated && res.data) onAnnouncementUpdated(res.data);
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } catch {
      // ignore
    }
  };

  const handleToggleReaction = async (emoji = '👍') => {
    if (isPreview || reacting) return;
    setReacting(true);
    setReactionPickerOpen(false);
    try {
      const res = await api.post(`/announcements/${announcement._id}/react`, { emoji });
      if (onAnnouncementUpdated && res.data) onAnnouncementUpdated(res.data);
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } catch {
      // ignore
    } finally {
      setReacting(false);
    }
  };

  const handleForwardSubmit = async (e) => {
    e.preventDefault();
    if (isPreview || forwardSelected.length === 0) return;
    setForwarding(true);
    setForwardError('');
    setForwardSuccess('');
    try {
      const res = await api.post(`/announcements/${announcement._id}/forward`, {
        targetUsers: forwardSelected,
        note: forwardNote,
      });
      const names = chatStaff
        .filter((s) => forwardSelected.includes(String(s._id)))
        .map((s) => s.name)
        .join(', ');
      const tgSent = res.data?.telegramSent || 0;
      const tgUnlinked = res.data?.telegramUnlinked || [];
      const tgNote = tgSent > 0
        ? ` · Telegram bot alert sent (${tgSent})`
        : tgUnlinked.length > 0
          ? ' · Saved in Portal (no Telegram linked for staff)'
          : '';
      setForwardSuccess(`Forwarded to ${names || 'selected staff'}${tgNote}`);
      setForwardSelected([]);
      setForwardNote('');
      setForwardOpen(false);
      if (onAnnouncementUpdated && res.data) onAnnouncementUpdated(res.data);
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } catch (err) {
      setForwardError(err.response?.data?.message || 'Could not forward announcement.');
    } finally {
      setForwarding(false);
    }
  };

  return (
    <>
      <div
        className={`relative overflow-hidden rounded-2xl transition-all ${cardThemeCls} ${compact ? 'p-3 sm:p-3.5' : 'p-4 sm:p-5'
          } ${announcement?.isActive === false ? 'opacity-65' : ''} ${highlighted ? 'ring-4 ring-blue-500/35' : ''
          }`}
      >
        {/* Left vertical accent bar */}
        <div className={`absolute inset-y-0 left-0 w-1.5 ${accentBarCls}`} />

        <div className="pl-2 space-y-2">
          {/* Top Row: Icon + Title + Badges */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <span className={`mt-0.5 flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl ${iconBgCls}`}>
                {isQuestion ? (
                  <span className="text-sm sm:text-base leading-none">{qMood.emoji}</span>
                ) : (
                  <PriorityIcon size={compact ? 15 : 17} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className={`text-sm sm:text-[15px] font-extrabold tracking-tight ${titleCls}`}>
                    {announcement.title}
                  </h3>
                  {announcement.pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/10 dark:bg-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                      <Pin size={10} /> Pinned
                    </span>
                  )}
                  {announcement.isActive === false && (
                    <span className="inline-flex items-center rounded-full bg-slate-200 dark:bg-slate-700 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      Archived
                    </span>
                  )}
                </div>

                {/* Meta tags row */}
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {isAppreciation ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 to-yellow-500 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-950 shadow-2xs">
                      <Award size={11} />
                      {announcement.awardBadge || 'Staff Appreciation'}
                    </span>
                  ) : isQuestion ? (
                    <>
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${qMood.badgeCls}`}>
                        <span>{qMood.emoji}</span>
                        <span>{qMood.label}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${announcement.questionStatus === 'answered'
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/70 dark:text-emerald-200'
                          : 'border-violet-300 bg-violet-100 text-violet-800 dark:border-violet-500/40 dark:bg-violet-950/70 dark:text-violet-200'
                          }`}
                      >
                        {announcement.questionStatus === 'answered' ? '✅ Answered' : '💬 Open Question'}
                      </span>
                    </>
                  ) : isActivityReminder ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-cyan-500 to-indigo-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-2xs">
                      <Activity size={11} />
                      Activity &amp; Login Reminder
                    </span>
                  ) : isWeeklyDigest ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-indigo-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-2xs">
                      <BarChart3 size={11} />
                      Weekly Monday Digest
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${cfg.badgeCls}`}>
                      <span className={`h-1.5 w-1.5 rounded-full bg-white/90 ${announcement.priority === 'urgent' ? 'animate-ping' : ''}`} />
                      {cfg.label}
                    </span>
                  )}

                  {announcement.audienceType === 'all' ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/70 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                      <Users size={10} /> All Employees
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 dark:border-blue-500/40 bg-blue-50/90 dark:bg-blue-950/60 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-200">
                      <UserCheck size={10} />
                      To: {targets.length ? targets.map((t) => t.name || 'Staff').join(', ') : 'Specific Staff'}
                    </span>
                  )}

                  {needsAck && !isAck && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 dark:border-rose-500/50 bg-rose-100/90 dark:bg-rose-950/70 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-200">
                      <ShieldAlert size={10} /> Acknowledgement Required
                    </span>
                  )}

                  {isHonoreeMe && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                      <Star size={10} /> Recognizing You!
                    </span>
                  )}

                  {(isMentionedMe || isTargetedMe) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                      <AtSign size={10} /> {isMentionedMe ? 'Mentioned You' : 'For You'}
                    </span>
                  )}

                  {latestForwardToMe && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                      <Forward size={10} /> Forwarded by {latestForwardToMe.fromUserName}
                      {latestForwardToMe.note ? ` · "${latestForwardToMe.note}"` : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Admin or Question-Author Actions */}
            {(canManage || onEdit || onDelete) && (
              <div className="flex items-center gap-1 shrink-0">
                {canManage && onTogglePin && (
                  <button
                    type="button"
                    onClick={() => onTogglePin(announcement)}
                    className={`rounded-lg p-1.5 text-xs transition ${announcement.pinned
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-ink-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-ink-700'
                      }`}
                    title={announcement.pinned ? 'Unpin' : 'Pin to top'}
                  >
                    <Pin size={13} />
                  </button>
                )}
                {canManage && onToggleActive && (
                  <button
                    type="button"
                    onClick={() => onToggleActive(announcement)}
                    className={`rounded-lg p-1.5 text-xs transition ${announcement.isActive !== false
                      ? 'text-emerald-600 hover:bg-emerald-100/70 dark:text-emerald-400'
                      : 'text-ink-400 hover:bg-black/5'
                      }`}
                    title={announcement.isActive !== false ? 'Archive / Deactivate' : 'Activate'}
                  >
                    <Power size={13} />
                  </button>
                )}
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(announcement)}
                    className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-100/70 dark:text-amber-400 transition"
                    title="Edit announcement"
                  >
                    <Pencil size={13} />
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(announcement)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100/70 dark:text-rose-400 transition"
                    title="Delete announcement"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* A4 Certificate Preview Header & Honoree Spotlight (Appreciation Award) */}
          {isAppreciation && (
            <div className="relative overflow-hidden rounded-2xl border-2 border-amber-400/90 dark:border-amber-500/60 bg-gradient-to-br from-[#fffdf7] via-[#fef9e7] to-[#fff6dc] dark:from-[#0f172a] dark:via-[#15203b] dark:to-[#1a1306] p-3 sm:p-4 shadow-sm">
              {/* Inner Gold Hairline Frame */}
              <div className="pointer-events-none absolute inset-1.5 rounded-xl border border-amber-500/35 dark:border-amber-400/25" />

              <div className="relative space-y-2.5">
                {/* Top Baba Roti Crest + A4 Certificate Button */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/60 dark:border-amber-500/30 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#0f172a] border border-amber-400 text-amber-300 shadow-xs">
                      <Award size={16} />
                    </span>
                    <div>
                      <div className="font-serif text-xs sm:text-sm font-black uppercase tracking-[0.16em] text-[#1e3a5f] dark:text-amber-300">
                        Baba Roti Café &amp; Bakery
                      </div>
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-700 dark:text-amber-400/90">
                        Certificate of Appreciation · A4 Executive Award
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCertModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1e3a5f] to-[#0f294a] hover:from-[#264975] hover:to-[#15365f] px-3 py-1.5 text-[11px] font-bold text-amber-200 border border-amber-400/60 shadow-sm transition cursor-pointer"
                    title="Open & print full A4 Landscape Certificate"
                  >
                    <Printer size={13} />
                    <span>Open / Print A4 Certificate</span>
                  </button>
                </div>

                {/* Proudly Presented To + Honoree Names */}
                {honorees.length > 0 && (
                  <div className="flex flex-col items-center text-center py-1 gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                      This Certificate is Proudly Presented To
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {honorees.map((h) => (
                        <div
                          key={h._id || h.name}
                          className="inline-flex items-center gap-2 rounded-full border border-amber-400/80 dark:border-amber-500/50 bg-white/90 dark:bg-[#0b152c] px-3.5 py-1 shadow-xs"
                        >
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-amber-600 text-[10px] font-black text-white">
                            {(h.name?.[0] || '★').toUpperCase()}
                          </span>
                          <span className="font-serif text-sm sm:text-base font-extrabold text-[#1e3a5f] dark:text-amber-200">
                            {h.name}
                          </span>
                          {h.role && (
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                              · {h.role}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/90 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-600/40 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-900 dark:text-amber-200">
                      <Star size={10} className="fill-amber-500 text-amber-500" />
                      {announcement.awardBadge || 'Staff Appreciation Award'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Activity & Login Reminder Banner */}
          {isActivityReminder && (announcement.inactiveSnapshot || []).length > 0 && !compact && (
            <div className="rounded-2xl border border-cyan-300/80 dark:border-cyan-500/40 bg-gradient-to-r from-cyan-100/70 via-sky-50/90 to-indigo-100/70 dark:from-cyan-950/50 dark:via-[#0b183d]/90 dark:to-indigo-950/50 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-cyan-900 dark:text-cyan-200">
                  <Activity size={14} className="text-cyan-600 dark:text-cyan-400" />
                  <span>Staff Detected Not Logged In / Inactive ({announcement.inactiveSnapshot.length})</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-cyan-600 text-white px-2.5 py-0.5 text-[10px] font-bold">
                  📱 Please Open &amp; Use System Daily
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {announcement.inactiveSnapshot.map((item, idx) => (
                  <span
                    key={item.user || idx}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold ${item.neverLoggedIn
                      ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-200'
                      : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200'
                      }`}
                  >
                    <span>{item.neverLoggedIn ? '🔒' : '⏳'}</span>
                    <span>{item.name}</span>
                    {item.role && <span className="opacity-70 font-medium text-[10px]">({item.role})</span>}
                    <span className="rounded-md bg-white/80 dark:bg-black/30 px-1.5 py-0.5 text-[10px] font-extrabold">
                      {item.neverLoggedIn ? 'Never logged in' : `${item.daysInactive}d ago`}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Weekly Monday Digest Visual Dashboard */}
          {isWeeklyDigest && announcement.weeklyDigestSnapshot && !compact && (() => {
            const snap = announcement.weeklyDigestSnapshot;
            return (
              <div className="rounded-2xl border border-emerald-300/80 dark:border-emerald-500/40 bg-white/80 dark:bg-[#08152b]/80 p-3.5 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {snap.includeRecipes !== false && (
                    <>
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-950/40 p-2.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          ✅ Has Recipe
                        </p>
                        <p className="mt-1 text-xl font-black text-emerald-900 dark:text-emerald-100">
                          {snap.hasRecipeCount || 0}
                          <span className="text-[11px] font-semibold opacity-70"> / {snap.totalProducts || 0}</span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/40 p-2.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                          ⚠️ No Recipe
                        </p>
                        <p className="mt-1 text-xl font-black text-amber-900 dark:text-amber-100">
                          {snap.noRecipeCount || 0}
                        </p>
                      </div>
                    </>
                  )}
                  {snap.includeStock !== false && (
                    <>
                      <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/40 p-2.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                          🚨 Out of Stock
                        </p>
                        <p className="mt-1 text-xl font-black text-rose-900 dark:text-rose-100">
                          {snap.outOfStockCount || 0}
                        </p>
                      </div>
                      <div className="rounded-xl border border-orange-200 dark:border-orange-500/30 bg-orange-50/80 dark:bg-orange-950/40 p-2.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-orange-700 dark:text-orange-300">
                          🟡 Low Stock
                        </p>
                        <p className="mt-1 text-xl font-black text-orange-900 dark:text-orange-100">
                          {snap.lowStockCount || 0}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {snap.includeRecipes !== false && (snap.noRecipeItems || []).length > 0 && (
                  <div className="rounded-xl border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/25 p-2.5">
                    <p className="text-[11px] font-extrabold text-amber-800 dark:text-amber-200 mb-1.5">
                      🍽️ Menu Items Missing Recipe ({snap.noRecipeCount}):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {snap.noRecipeItems.slice(0, 10).map((it, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center rounded-lg border border-amber-300/80 bg-white dark:bg-black/30 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200"
                        >
                          {it.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {snap.includeStock !== false && (snap.outOfStockItems || []).length > 0 && (
                  <div className="rounded-xl border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-950/25 p-2.5">
                    <p className="text-[11px] font-extrabold text-rose-800 dark:text-rose-200 mb-1.5">
                      🚨 Out of Stock Materials ({snap.outOfStockCount}):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {snap.outOfStockItems.slice(0, 10).map((it, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center rounded-lg border border-rose-300/80 bg-white dark:bg-black/30 px-2 py-0.5 text-[11px] font-semibold text-rose-900 dark:text-rose-200"
                        >
                          {it.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {snap.includePerformers !== false && (snap.topPerformers || []).length > 0 && (
                  <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-gradient-to-r from-indigo-50/70 to-amber-50/60 dark:from-indigo-950/40 dark:to-amber-950/20 p-2.5">
                    <p className="text-[11px] font-extrabold text-indigo-900 dark:text-indigo-200 mb-1.5">
                      🏆 Top System Performers (Last 7 Days):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {snap.topPerformers.map((p, idx) => {
                        const medals = ['🥇', '🥈', '🥉', '⭐', '⭐'];
                        return (
                          <span
                            key={p.userId || idx}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-white dark:bg-black/30 px-2.5 py-1 text-[11px] font-bold text-indigo-950 dark:text-indigo-100 shadow-2xs"
                          >
                            <span>{medals[idx] || '⭐'}</span>
                            <span>{p.name}</span>
                            {p.role && <span className="opacity-65 text-[10px]">({p.role})</span>}
                            <span className="rounded-md bg-indigo-100 dark:bg-indigo-900/60 px-1.5 py-0.5 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-200">
                              {p.actionsCount} actions
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Question Resolution Status Banner */}
          {isQuestion && announcement.questionStatus && announcement.questionStatus !== 'open' && (
            <div className={`rounded-xl px-3 py-2 text-xs font-bold flex flex-wrap items-start gap-2 ${announcement.questionStatus === 'resolved'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
              : announcement.questionStatus === 'pending'
                ? 'bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/40 text-amber-800 dark:text-amber-200'
                : 'bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/40 text-sky-800 dark:text-sky-200'
              }`}>
              <div className="flex items-center gap-1.5 flex-wrap">
                {announcement.questionStatus === 'resolved' ? (
                  <>
                    <CheckCircle2 size={13} />
                    <span>✅ Resolved</span>
                    {announcement.questionResolvedByName && (
                      <span className="font-normal opacity-80">by {announcement.questionResolvedByName}</span>
                    )}
                    {announcement.questionResolvedAt && (
                      <span className="font-normal opacity-70">· {new Date(announcement.questionResolvedAt).toLocaleDateString()}</span>
                    )}
                  </>
                ) : announcement.questionStatus === 'pending' ? (
                  <><Clock size={13} /><span>⏳ Pending</span></>
                ) : (
                  <><CheckCircle2 size={13} /><span>💬 Answered</span></>
                )}
              </div>
              {announcement.questionStatus === 'pending' && announcement.questionPendingReason && (
                <p className="w-full font-normal opacity-90 mt-0.5 italic">
                  &quot;{announcement.questionPendingReason}&quot;
                </p>
              )}
            </div>
          )}

          {/* Message Body */}
          <p className={`whitespace-pre-wrap leading-relaxed text-ink-800 dark:text-slate-100 font-medium ${compact ? 'text-xs sm:text-[13px] line-clamp-3' : 'text-[13.5px] sm:text-sm'}`}>
            {renderMessageWithMentions(announcement.message, mentions)}
          </p>

          {/* Rich Media Attachments (Photos, Videos, Files) */}
          <PortalMediaGallery attachments={announcement.attachments || []} compact={compact} />

          {/* Mentioned Employee Chips */}
          {mentions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-ink-400 dark:text-slate-400">
                Mentioned:
              </span>
              {mentions.map((m) => (
                <span
                  key={m._id || m.name}
                  className="inline-flex items-center gap-1 rounded-full border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200"
                >
                  <AtSign size={10} />
                  {m.name}
                  {m.role ? <span className="opacity-70 text-[10px]">({m.role})</span> : null}
                </span>
              ))}
            </div>
          )}

          {/* Footer: Posted By + Timestamp + Replies Toggle + Acknowledge Button / Receipts */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-black/10 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-ink-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Clock size={12} className="opacity-75" />
                {isQuestion ? 'Asked by:' : 'Posted by:'}{' '}
                <strong className="text-ink-700 dark:text-slate-200">{posterLabel}</strong>
                {isQuestion && announcement.postedByRole && (
                  <span className="rounded-md bg-black/5 dark:bg-white/10 px-1.5 py-0.2 text-[10px] uppercase tracking-wider">
                    {announcement.postedByRole}
                  </span>
                )}
                {' · '}
                <span>{formatAnnouncementTimestamp(announcement.createdAt)}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {/* Like / React Button + Emoji Reaction Picker */}
              {!isPreview && (
                <div className="relative flex items-center gap-1" ref={reactBoxRef}>
                  <div className="inline-flex items-center rounded-lg border border-black/10 dark:border-white/15 bg-white/80 dark:bg-white/5 overflow-hidden">
                    <button
                      type="button"
                      disabled={reacting}
                      onClick={() => handleToggleReaction(myReaction?.emoji || '👍')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold transition ${myReaction
                        ? 'bg-blue-600 text-white'
                        : 'text-ink-600 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-white/10'
                        }`}
                      title={myReaction ? `You reacted ${myReaction.emoji} — click to remove` : 'Like'}
                    >
                      {myReaction ? (
                        <span className="text-xs leading-none">{myReaction.emoji}</span>
                      ) : (
                        <ThumbsUp size={12} />
                      )}
                      <span>{myReaction ? 'Liked' : 'Like'}</span>
                      {reactions.length > 0 && (
                        <span className={`ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] ${myReaction ? 'bg-white/25 text-white' : 'bg-ink-100 dark:bg-white/10 text-ink-700 dark:text-slate-200'}`}>
                          {reactions.length}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReactionPickerOpen((o) => !o)}
                      className="px-1.5 py-1 text-[10px] font-bold text-ink-500 dark:text-slate-300 border-l border-black/10 dark:border-white/15 hover:bg-ink-100 dark:hover:bg-white/10"
                      title="Choose emoji reaction"
                    >
                      😊
                    </button>
                  </div>

                  {/* Grouped Reaction Summary Pills */}
                  {reactionSummary.length > 0 && (
                    <div className="hidden sm:flex items-center gap-1">
                      {reactionSummary.map((rs) => (
                        <button
                          key={rs.emoji}
                          type="button"
                          onClick={() => handleToggleReaction(rs.emoji)}
                          title={rs.names.length ? rs.names.join(', ') : `${rs.count} reaction(s)`}
                          className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10.5px] font-bold transition ${myReaction?.emoji === rs.emoji
                            ? 'border-blue-400 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200'
                            : 'border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 text-ink-600 dark:text-slate-300 hover:bg-white'
                            }`}
                        >
                          <span>{rs.emoji}</span>
                          <span>{rs.count}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {reactionPickerOpen && (
                    <div className="absolute bottom-9 left-0 z-30 flex items-center gap-1 rounded-2xl border border-ink-200 dark:border-[#24448a] bg-white dark:bg-[#091638] px-2 py-1.5 shadow-2xl">
                      {['👍', '❤️', '👏', '🔥', '✅'].map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleToggleReaction(emoji)}
                          className={`flex h-7 w-7 items-center justify-center rounded-xl text-base hover:scale-125 transition ${myReaction?.emoji === emoji ? 'bg-blue-100 dark:bg-blue-900/50' : 'hover:bg-ink-100 dark:hover:bg-white/10'
                            }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Comment Button */}
              {allowReply && !isPreview && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !repliesOpen;
                    setRepliesOpen(next);
                    if (next) setTimeout(() => replyInputRef.current?.focus(), 60);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${repliesOpen || replies.length > 0
                    ? 'border-blue-200 dark:border-blue-500/40 bg-blue-50/90 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200'
                    : 'border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 text-ink-600 dark:text-slate-300 hover:bg-white'
                    }`}
                >
                  <MessageSquare size={12} />
                  <span>Comment ({replies.length})</span>
                  {repliesOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              )}

              {/* Forward to Other Employee Button */}
              {!isPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setForwardOpen((o) => !o);
                    setForwardSuccess('');
                    setForwardError('');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${forwardOpen || forwards.length > 0
                    ? 'border-teal-200 dark:border-teal-500/40 bg-teal-50/90 dark:bg-teal-950/60 text-teal-700 dark:text-teal-200'
                    : 'border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 text-ink-600 dark:text-slate-300 hover:bg-white'
                    }`}
                  title="Forward this notice to another employee"
                >
                  <Forward size={12} />
                  <span>Forward{forwards.length > 0 ? ` (${forwards.length})` : ''}</span>
                </button>
              )}

              {isQuestion && !isPreview && (canManage || isAuthor) && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setResolutionPanel((o) => !o)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${announcement.questionStatus === 'resolved'
                      ? 'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : announcement.questionStatus === 'pending'
                        ? 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'border-violet-200 dark:border-violet-500/40 bg-violet-50/90 dark:bg-violet-950/60 text-violet-700 dark:text-violet-200 hover:bg-violet-100'
                      }`}
                  >
                    {announcement.questionStatus === 'resolved' ? (
                      <><CheckCircle2 size={12} /><span>Resolved ✓</span></>
                    ) : announcement.questionStatus === 'pending' ? (
                      <><Clock size={12} /><span>Pending ⏳</span></>
                    ) : (
                      <><CheckCircle2 size={12} /><span>Set Resolution</span></>
                    )}
                    <ChevronDown size={11} />
                  </button>

                  {resolutionPanel && (
                    <div className="absolute bottom-9 right-0 z-30 w-72 rounded-2xl border border-ink-200 dark:border-[#24448a] bg-white dark:bg-[#091638] shadow-2xl p-3 space-y-2.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-ink-400 dark:text-slate-400">
                        Update Question Status
                      </p>

                      {/* Resolved */}
                      <button
                        type="button"
                        disabled={resolutionSaving}
                        onClick={async () => {
                          setResolutionSaving(true);
                          try {
                            const res = await api.put(`/announcements/${announcement._id}`, { questionStatus: 'resolved' });
                            if (onAnnouncementUpdated) onAnnouncementUpdated(res.data);
                            setResolutionPanel(false);
                          } catch (_) { }
                          finally { setResolutionSaving(false); }
                        }}
                        className="flex w-full items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 transition text-left"
                      >
                        <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                        <div>
                          <p className="font-extrabold">✅ Mark Resolved</p>
                          <p className="text-[10px] font-normal opacity-80">Question answered &amp; closed</p>
                        </div>
                      </button>

                      {/* Pending with reason */}
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          disabled={resolutionSaving || !pendingReason.trim()}
                          onClick={async () => {
                            setResolutionSaving(true);
                            try {
                              const res = await api.put(`/announcements/${announcement._id}`, {
                                questionStatus: 'pending',
                                questionPendingReason: pendingReason,
                              });
                              if (onAnnouncementUpdated) onAnnouncementUpdated(res.data);
                              setResolutionPanel(false);
                              setPendingReason('');
                            } catch (_) { }
                            finally { setResolutionSaving(false); }
                          }}
                          className="flex w-full items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 transition text-left disabled:opacity-50"
                        >
                          <Clock size={14} className="text-amber-600 shrink-0" />
                          <div>
                            <p className="font-extrabold">⏳ Mark Pending</p>
                            <p className="text-[10px] font-normal opacity-80">Explain what&apos;s blocking below</p>
                          </div>
                        </button>
                        <textarea
                          rows={2}
                          value={pendingReason}
                          onChange={(e) => setPendingReason(e.target.value)}
                          placeholder="Reason it's pending… e.g. Waiting for technician, parts ordered…"
                          className="w-full rounded-xl border border-amber-200 dark:border-amber-500/40 bg-white dark:bg-[#0b183d] px-2.5 py-1.5 text-xs outline-none focus:border-amber-500 resize-none"
                        />
                      </div>

                      {/* Reopen */}
                      {(announcement.questionStatus === 'resolved' || announcement.questionStatus === 'pending' || announcement.questionStatus === 'answered') && (
                        <button
                          type="button"
                          disabled={resolutionSaving}
                          onClick={async () => {
                            setResolutionSaving(true);
                            try {
                              const res = await api.put(`/announcements/${announcement._id}`, { questionStatus: 'open' });
                              if (onAnnouncementUpdated) onAnnouncementUpdated(res.data);
                              setResolutionPanel(false);
                            } catch (_) { }
                            finally { setResolutionSaving(false); }
                          }}
                          className="flex w-full items-center gap-2 rounded-xl border border-sky-200 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-950/50 px-3 py-2 text-xs font-bold text-sky-800 dark:text-sky-200 hover:bg-sky-100 transition text-left"
                        >
                          <Forward size={14} className="text-sky-600 shrink-0" />
                          <p className="font-extrabold">🔄 Reopen Question</p>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setResolutionPanel(false)}
                        className="text-[10px] text-ink-400 hover:text-ink-600 w-full text-center pt-0.5"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}

              {canManage && (
                <button
                  type="button"
                  onClick={() => setShowReceipts((s) => !s)}
                  className="inline-flex items-center gap-1 rounded-lg border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-ink-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 transition"
                >
                  <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400" />
                  <span>{receipts.length} Read</span>
                  {showReceipts ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              )}

              {onAcknowledge && !isAck && announcement.isActive !== false && (
                <button
                  type="button"
                  disabled={acknowledgingId === announcement._id}
                  onClick={() => onAcknowledge(announcement)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white shadow-xs transition disabled:opacity-50 ${announcement.priority === 'urgent'
                    ? 'bg-red-600 hover:bg-red-700'
                    : announcement.priority === 'medium'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                >
                  <Check size={13} />
                  {acknowledgingId === announcement._id
                    ? 'Confirming…'
                    : needsAck
                      ? 'I Have Read & Acknowledge'
                      : 'Acknowledge'}
                </button>
              )}

              {isAck && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={12} /> Acknowledged
                </span>
              )}
            </div>
          </div>

          {/* Forward Confirmation Banner */}
          {forwardSuccess && (
            <div className="rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-500/40 px-3 py-1.5 text-xs font-bold text-teal-800 dark:text-teal-200 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5"><Forward size={12} /> {forwardSuccess}</span>
              <button type="button" onClick={() => setForwardSuccess('')}><X size={12} /></button>
            </div>
          )}

          {/* Forward to Staff Drawer */}
          {forwardOpen && !isPreview && (
            <form onSubmit={handleForwardSubmit} className="mt-2 rounded-2xl border border-teal-200 dark:border-teal-500/40 bg-teal-50/50 dark:bg-[#061c24] p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-teal-800 dark:text-teal-200">
                  <Forward size={13} /> Forward to Employee(s) ({forwardSelected.length})
                </span>
                <button type="button" onClick={() => setForwardOpen(false)} className="text-ink-400 hover:text-rose-600">
                  <X size={14} />
                </button>
              </div>

              {forwardError && <p className="text-[11px] font-semibold text-rose-600">{forwardError}</p>}

              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  value={forwardSearch}
                  onChange={(e) => setForwardSearch(e.target.value)}
                  placeholder="Search employee name or role…"
                  className="w-full rounded-xl border border-teal-200 dark:border-teal-500/40 bg-white dark:bg-[#0b183d] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-teal-500"
                />
              </div>

              <div className="max-h-36 overflow-y-auto rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#091638] p-1 space-y-0.5">
                {chatStaff
                  .filter((s) => String(s._id) !== uid)
                  .filter((s) => `${s.name} ${s.role || ''} ${s.department || ''}`.toLowerCase().includes(forwardSearch.toLowerCase()))
                  .map((s) => {
                    const id = String(s._id);
                    const checked = forwardSelected.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          setForwardSelected((prev) =>
                            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                          )
                        }
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${checked
                          ? 'bg-teal-50 dark:bg-teal-900/40 text-teal-900 dark:text-teal-100 font-bold'
                          : 'text-ink-700 dark:text-slate-200 hover:bg-ink-50 dark:hover:bg-white/5'
                          }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className={`flex h-4 w-4 items-center justify-center rounded border ${checked ? 'border-teal-600 bg-teal-600 text-white' : 'border-ink-300 dark:border-slate-500'}`}>
                            {checked && <Check size={10} />}
                          </span>
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span className="text-[10px] text-ink-400">{s.role}</span>
                      </button>
                    );
                  })}
              </div>

              <div className="flex items-center gap-2">
                <input
                  value={forwardNote}
                  onChange={(e) => setForwardNote(e.target.value)}
                  placeholder="Optional note (e.g. Please check this update)…"
                  className="flex-1 rounded-xl border border-teal-200 dark:border-teal-500/40 bg-white dark:bg-[#0b183d] px-3 py-1.5 text-xs outline-none focus:border-teal-500"
                />
                <button
                  type="submit"
                  disabled={forwarding || forwardSelected.length === 0}
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-600 hover:bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs disabled:opacity-45 transition"
                >
                  <Forward size={12} />
                  {forwarding ? 'Forwarding…' : 'Send Forward'}
                </button>
              </div>
            </form>
          )}

          {/* Admin Read Receipts Drawer */}
          {canManage && showReceipts && (
            <div className="mt-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white/80 dark:bg-black/25 p-2.5 text-xs">
              <p className="font-bold text-ink-700 dark:text-slate-200 mb-1.5">
                Staff Acknowledgement Receipts ({receipts.length})
              </p>
              {receipts.length === 0 ? (
                <p className="text-ink-400 dark:text-slate-400 text-[11px]">No staff acknowledgements recorded yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {receipts.map((r, i) => (
                    <span
                      key={r.user || i}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-600/30 px-2 py-0.5 text-[11px] text-emerald-800 dark:text-emerald-200"
                    >
                      <Check size={10} />
                      <strong>{r.userName || 'Staff'}</strong>
                      <span className="opacity-70">· {formatAnnouncementTimestamp(r.at)}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* iTop-Style Staff Discussion / Reply Chat Thread */}
          {allowReply && repliesOpen && !isPreview && (
            <div className="mt-2 rounded-2xl border border-black/10 dark:border-white/15 bg-white/85 dark:bg-[#07122c]/90 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  <MessageSquare size={12} /> Staff Chat Thread · Live Updates (10s)
                </span>
                <span className="text-[10.5px] text-ink-400">{replies.length} message(s)</span>
              </div>

              {/* Replies List */}
              {replies.length === 0 ? (
                <p className="text-[11.5px] text-ink-400 dark:text-slate-400 py-1">
                  No replies yet — start the conversation or type <code>@</code> to mention a colleague.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {replies.map((rep) => {
                    const isOwn = String(rep.user?._id || rep.user) === uid;
                    return (
                      <div
                        key={rep._id}
                        className={`rounded-xl border p-2.5 text-xs ${isOwn
                          ? 'border-blue-200 dark:border-blue-500/40 bg-blue-50/70 dark:bg-blue-950/40'
                          : 'border-ink-100 dark:border-[#1c3266] bg-ink-50/60 dark:bg-[#0a183b]'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
                              {(rep.userName?.[0] || 'S').toUpperCase()}
                            </span>
                            <strong className="text-ink-900 dark:text-white truncate">
                              {rep.userName || 'Staff'}
                            </strong>
                            {rep.userRole && (
                              <span className="rounded bg-black/5 dark:bg-white/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-ink-500 dark:text-slate-300">
                                {rep.userRole}
                              </span>
                            )}
                            <span className="text-[10px] text-ink-400">
                              · {formatAnnouncementTimestamp(rep.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingTo(rep);
                                if (!replyText.toLowerCase().includes(`@${String(rep.userName || '').toLowerCase()}`)) {
                                  setReplyText((prev) => `@${rep.userName} ${prev}`);
                                }
                                setTimeout(() => replyInputRef.current?.focus(), 0);
                              }}
                              className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-blue-600 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-white/10"
                            >
                              Reply
                            </button>
                            {(isOwn || canManage) && (
                              <button
                                type="button"
                                onClick={() => handleDeleteReply(rep._id)}
                                className="rounded p-1 text-rose-500 hover:bg-rose-100/70 dark:hover:bg-rose-950/50"
                                title="Delete reply"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        </div>

                        {rep.replyToName && (
                          <div className="mt-1 inline-flex items-center gap-1 rounded bg-black/5 dark:bg-white/5 px-1.5 py-0.5 text-[10px] text-ink-500 dark:text-slate-400">
                            <CornerDownRight size={10} /> Replying to <strong>{rep.replyToName}</strong>
                          </div>
                        )}

                        {rep.message && (
                          <p className="mt-1 whitespace-pre-wrap text-xs text-ink-800 dark:text-slate-100 leading-relaxed">
                            {renderMessageWithMentions(rep.message, rep.mentions || [])}
                          </p>
                        )}
                        {rep.attachments?.length > 0 && (
                          <PortalMediaGallery attachments={rep.attachments} compact={true} />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Reply Composer */}
              <form onSubmit={handleSendReply} className="relative space-y-1.5 pt-1">
                {replyingTo && (
                  <div className="flex items-center justify-between rounded-lg bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 text-[11px] text-blue-700 dark:text-blue-200">
                    <span className="inline-flex items-center gap-1">
                      <CornerDownRight size={11} /> Replying to <strong>{replyingTo.userName}</strong>
                    </span>
                    <button type="button" onClick={() => setReplyingTo(null)} className="hover:text-rose-600">
                      <X size={12} />
                    </button>
                  </div>
                )}

                {replyAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {replyAttachments.map((att, idx) => (
                      <span
                        key={`${att.url}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-500/40 bg-blue-50/70 dark:bg-blue-950/40 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:text-blue-200"
                      >
                        <Paperclip size={10} />
                        <span className="max-w-[140px] truncate">{att.name}</span>
                        <button
                          type="button"
                          onClick={() => setReplyAttachments((p) => p.filter((_, i) => i !== idx))}
                          className="hover:text-rose-600"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {replyError && (
                  <p className="text-[11px] font-semibold text-rose-600">{replyError}</p>
                )}

                <div className="flex items-center gap-2">
                  <input
                    ref={replyFileRef}
                    type="file"
                    multiple
                    accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip"
                    className="hidden"
                    onChange={(e) => handleReplyFileUpload(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={replyUploading}
                    onClick={() => replyFileRef.current?.click()}
                    className="inline-flex items-center justify-center rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] p-2 text-ink-600 dark:text-slate-300 hover:bg-blue-50 hover:text-blue-600 transition"
                    title="Attach photo, video, or file"
                  >
                    {replyUploading ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />}
                  </button>
                  <input
                    ref={replyInputRef}
                    value={replyText}
                    onChange={(e) => handleReplyInputChange(e.target.value)}
                    placeholder="Write a reply, attach photo/video/file, or type @ to mention…"
                    className="flex-1 rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={replySending || replyUploading || (!replyText.trim() && replyAttachments.length === 0)}
                    className="inline-flex items-center gap-1 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs disabled:opacity-45 transition"
                  >
                    <Send size={12} />
                    <span className="hidden sm:inline">{replySending ? 'Sending…' : 'Send'}</span>
                  </button>
                </div>

                {mentionMatches.length > 0 && (
                  <div className="absolute bottom-10 left-0 z-30 w-64 rounded-xl border border-blue-200 dark:border-[#24448a] bg-white dark:bg-[#091638] shadow-xl p-1 space-y-0.5">
                    {mentionMatches.map((s) => (
                      <button
                        key={s._id}
                        type="button"
                        onClick={() => insertReplyMention(s)}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-blue-50 dark:hover:bg-blue-950/60"
                      >
                        <span className="font-bold text-ink-800 dark:text-white">@{s.name}</span>
                        <span className="text-[10px] text-ink-400">{s.role}</span>
                      </button>
                    ))}
                  </div>
                )}
              </form>
            </div>
          )}
        </div>
      </div>

      {isAppreciation && (
        <A4CertificateModal
          open={certModalOpen}
          onClose={() => setCertModalOpen(false)}
          announcement={announcement}
        />
      )}
    </>
  );
}
