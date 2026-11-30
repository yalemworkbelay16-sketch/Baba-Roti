import React, { useState } from 'react';
import {
  Megaphone, AlertOctagon, AlertTriangle, CheckCircle2, Users, UserCheck,
  AtSign, Pin, ShieldAlert, Clock, Check, Pencil, Trash2, Power, ChevronDown, ChevronUp,
} from 'lucide-react';
import { getLocalDateKey, shiftDateKey } from '../../utils/dateTime';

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

  if (!names.length && !text.includes('@')) {
    return text;
  }

  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const patternStr = escaped.length
    ? `(@(?:${escaped.join('|')})|@[A-Za-z][A-Za-z0-9_.-]*)`
    : '(@[A-Za-z][A-Za-z0-9_.-]*)';
  const regex = new RegExp(patternStr, 'gi');

  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (part && part.startsWith('@')) {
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
  highlighted = false,
  onAcknowledge,
  acknowledgingId = null,
  onEdit,
  onDelete,
  onToggleActive,
  onTogglePin,
}) {
  const [showReceipts, setShowReceipts] = useState(false);

  const cfg = PRIORITY_CONFIG[announcement?.priority] || PRIORITY_CONFIG.normal;
  const PriorityIcon = cfg.icon;
  const uid = String(currentUserId || '');
  const isAck = Boolean(
    announcement?.isAcknowledged ||
      (announcement?.acknowledgedBy || []).some((a) => String(a.user?._id || a.user) === uid)
  );
  const isMentionedMe = Boolean(
    announcement?.isMentioned ||
      (announcement?.mentions || []).some((m) => String(m?._id || m) === uid)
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
  const receipts = announcement?.acknowledgedBy || [];

  return (
    <div
      className={`relative overflow-hidden rounded-2xl transition-all ${cfg.cardCls} ${
        compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'
      } ${announcement?.isActive === false ? 'opacity-65' : ''} ${
        highlighted ? 'ring-4 ring-blue-500/35' : ''
      }`}
    >
      {/* Left vertical accent bar */}
      <div className={`absolute inset-y-0 left-0 w-1.5 ${cfg.accentBarCls}`} />

      <div className="pl-2 space-y-2.5">
        {/* Top Row: Icon + Title + Badges */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${cfg.iconBgCls}`}>
              <PriorityIcon size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className={`text-sm sm:text-[15px] font-extrabold tracking-tight ${cfg.titleCls}`}>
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
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${cfg.badgeCls}`}>
                  <span className={`h-1.5 w-1.5 rounded-full bg-white/90 ${announcement.priority === 'urgent' ? 'animate-ping' : ''}`} />
                  {cfg.label}
                </span>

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

                {(isMentionedMe || isTargetedMe) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                    <AtSign size={10} /> {isMentionedMe ? 'Mentioned You' : 'For You'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Admin Actions */}
          {canManage && (
            <div className="flex items-center gap-1 shrink-0">
              {onTogglePin && (
                <button
                  type="button"
                  onClick={() => onTogglePin(announcement)}
                  className={`rounded-lg p-1.5 text-xs transition ${
                    announcement.pinned
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-ink-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-ink-700'
                  }`}
                  title={announcement.pinned ? 'Unpin' : 'Pin to top'}
                >
                  <Pin size={13} />
                </button>
              )}
              {onToggleActive && (
                <button
                  type="button"
                  onClick={() => onToggleActive(announcement)}
                  className={`rounded-lg p-1.5 text-xs transition ${
                    announcement.isActive !== false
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

        {/* Message Body */}
        <p className="whitespace-pre-wrap text-[13.5px] sm:text-sm leading-relaxed text-ink-800 dark:text-slate-100 font-medium">
          {renderMessageWithMentions(announcement.message, mentions)}
        </p>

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

        {/* Footer: Posted By + Timestamp + Acknowledge Button / Receipts */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-black/10 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-ink-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Clock size={12} className="opacity-75" />
              Posted by: <strong className="text-ink-700 dark:text-slate-200">{posterLabel}</strong>
              {' · '}
              <span>{formatAnnouncementTimestamp(announcement.createdAt)}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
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
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white shadow-xs transition disabled:opacity-50 ${
                  announcement.priority === 'urgent'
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

        {/* Admin Read Receipts Drawer */}
        {canManage && showReceipts && (
          <div className="mt-2 rounded-xl border border-black/10 dark:border-white/10 bg-white/80 dark:bg-black/25 p-2.5 text-xs">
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
      </div>
    </div>
  );
}
