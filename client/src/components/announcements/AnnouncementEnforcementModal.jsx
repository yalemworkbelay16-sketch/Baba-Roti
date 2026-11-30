import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Megaphone, ShieldAlert, CheckCheck, ExternalLink, X } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import AnnouncementCard from './AnnouncementCard';

export default function AnnouncementEnforcementModal() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState([]);
  const [open, setOpen] = useState(false);
  const [dismissedSessionIds, setDismissedSessionIds] = useState(() => new Set());
  const [ackLoadingId, setAckLoadingId] = useState(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const prevUserIdRef = useRef(null);

  const fetchPending = useCallback(async () => {
    if (!user?._id) {
      setPending([]);
      setOpen(false);
      return;
    }
    try {
      const res = await api.get('/announcements/pending-enforcement');
      const rows = Array.isArray(res.data) ? res.data : [];
      setPending(rows);
      const hasActionable = rows.some(
        (a) =>
          Boolean(a.requireAcknowledge) ||
          a.priority === 'urgent' ||
          !dismissedSessionIds.has(a._id)
      );
      if (rows.length > 0 && hasActionable) {
        setOpen(true);
      } else if (rows.length === 0) {
        setOpen(false);
      }
    } catch {
      // silent background check
    }
  }, [user?._id, dismissedSessionIds]);

  // Reset dismissed set whenever user changes (fresh login!)
  useEffect(() => {
    if (user?._id !== prevUserIdRef.current) {
      prevUserIdRef.current = user?._id || null;
      setDismissedSessionIds(new Set());
      if (user?._id) {
        fetchPending();
      } else {
        setPending([]);
        setOpen(false);
      }
    }
  }, [user?._id, fetchPending]);

  // Poll every 10 seconds + listen to manual refresh events from InformationPortal / Topbar
  useEffect(() => {
    if (!user?._id) return;
    const timer = setInterval(fetchPending, 10000);
    const handleRefresh = () => fetchPending();
    window.addEventListener('announcements:refresh', handleRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('announcements:refresh', handleRefresh);
    };
  }, [user?._id, fetchPending]);

  if (!open || pending.length === 0) return null;

  const hasMandatoryEnforcement = pending.some(
    (a) => a.priority === 'urgent' || Boolean(a.requireAcknowledge)
  );

  const handleAcknowledgeOne = async (ann) => {
    setAckLoadingId(ann._id);
    try {
      await api.post(`/announcements/${ann._id}/acknowledge`);
      const next = pending.filter((p) => p._id !== ann._id);
      setPending(next);
      if (next.length === 0) setOpen(false);
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } catch {
      // ignore transient error
    } finally {
      setAckLoadingId(null);
    }
  };

  const handleAcknowledgeAll = async () => {
    setBulkLoading(true);
    try {
      await Promise.all(pending.map((a) => api.post(`/announcements/${a._id}/acknowledge`)));
      setPending([]);
      setOpen(false);
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } catch {
      // ignore
    } finally {
      setBulkLoading(false);
    }
  };

  const handleCloseIfOptional = () => {
    if (hasMandatoryEnforcement) return;
    setDismissedSessionIds((prev) => {
      const n = new Set(prev);
      pending.forEach((p) => n.add(p._id));
      return n;
    });
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5"
      onClick={hasMandatoryEnforcement ? undefined : handleCloseIfOptional}
    >
      <div
        className={`relative w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl bg-white dark:bg-[#08132e] shadow-2xl ${
          hasMandatoryEnforcement
            ? 'border-2 border-red-500 ring-4 ring-red-500/20'
            : 'border border-blue-200 dark:border-[#1e3a73]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-5 py-4 border-b ${
            hasMandatoryEnforcement
              ? 'bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white border-red-500/40'
              : 'bg-gradient-to-r from-[#0a183b] via-[#132b64] to-[#1d4ed8] text-white border-blue-500/30'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-xs">
              {hasMandatoryEnforcement ? <ShieldAlert size={20} /> : <Megaphone size={20} />}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                  {hasMandatoryEnforcement
                    ? 'Important Staff Notice — Action Required'
                    : 'Information Portal — Today’s Announcements'}
                </h2>
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                  {pending.length}
                </span>
              </div>
              <p className="text-xs text-white/85 truncate">
                {hasMandatoryEnforcement
                  ? 'Please read and acknowledge all required announcements to continue working.'
                  : 'Posted by System Administration for your shift & daily briefing.'}
              </p>
            </div>
          </div>

          {!hasMandatoryEnforcement && (
            <button
              type="button"
              onClick={handleCloseIfOptional}
              className="rounded-xl p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition"
              title="Close for now"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Body — Announcement Cards */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {pending.map((ann) => (
            <AnnouncementCard
              key={ann._id}
              announcement={ann}
              currentUserId={user?._id}
              onAcknowledge={handleAcknowledgeOne}
              acknowledgingId={ackLoadingId}
            />
          ))}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-ink-100 dark:border-[#1b2f5e] bg-ink-50/70 dark:bg-[#050e24]">
          <button
            type="button"
            disabled={hasMandatoryEnforcement}
            onClick={() => {
              if (hasMandatoryEnforcement) return;
              handleCloseIfOptional();
              navigate('/information-portal');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ExternalLink size={13} /> Open Information Portal
          </button>

          <div className="flex items-center gap-2">
            {!hasMandatoryEnforcement && (
              <button
                type="button"
                onClick={handleCloseIfOptional}
                className="rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0d1c45] px-3.5 py-2 text-xs font-semibold text-ink-600 dark:text-slate-200 hover:bg-ink-50 transition"
              >
                Remind Later
              </button>
            )}
            <button
              type="button"
              disabled={bulkLoading}
              onClick={handleAcknowledgeAll}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition disabled:opacity-50 ${
                hasMandatoryEnforcement
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <CheckCheck size={15} />
              {bulkLoading
                ? 'Confirming…'
                : pending.length > 1
                  ? `Acknowledge All (${pending.length}) & Continue`
                  : 'I Have Read & Acknowledge'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
