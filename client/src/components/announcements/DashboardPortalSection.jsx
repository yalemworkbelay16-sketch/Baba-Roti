import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Megaphone, Plus, ChevronRight, ChevronLeft, ChevronDown, ChevronUp,
} from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import AnnouncementCard from './AnnouncementCard';

export default function DashboardPortalSection({ compact = false }) {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState([]);
  const [ackLoadingId, setAckLoadingId] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('dashboardPortalCollapsed') === 'true';
    } catch {
      return false;
    }
  });

  const canManage = ['admin', 'dev'].includes(String(user?.role || '').toLowerCase());

  const fetchPortal = useCallback(async () => {
    if (!user?._id) return;
    try {
      const res = await api.get('/announcements/portal', { params: { scope: 'feed' } });
      const rows = Array.isArray(res.data) ? res.data : [];
      setAnnouncements(rows);
      setActiveIndex((idx) => (rows.length > 0 ? Math.min(idx, rows.length - 1) : 0));
    } catch {
      // silent
    }
  }, [user?._id]);

  // Auto-refresh every 10 seconds + instant custom-event updates
  useEffect(() => {
    fetchPortal();
    const timer = setInterval(fetchPortal, 10000);
    const onRefresh = () => fetchPortal();
    window.addEventListener('announcements:refresh', onRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('announcements:refresh', onRefresh);
    };
  }, [fetchPortal]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dashboardPortalCollapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleAcknowledge = async (ann) => {
    setAckLoadingId(ann._id);
    try {
      await api.post(`/announcements/${ann._id}/acknowledge`);
      await fetchPortal();
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } finally {
      setAckLoadingId(null);
    }
  };

  if (announcements.length === 0 && !canManage) return null;

  const urgentCount = announcements.filter((a) => a.priority === 'urgent').length;
  const mediumCount = announcements.filter((a) => a.priority === 'medium').length;
  const normalCount = announcements.filter((a) => a.priority === 'normal').length;
  const unreadCount = announcements.filter((a) => !a.isAcknowledged).length;
  const currentAnn = announcements[activeIndex] || announcements[0] || null;

  return (
    <section className="rounded-2xl border border-ink-200/80 dark:border-[#1b2f5e] bg-white/95 dark:bg-[#07112b] px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-soft space-y-2.5">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-xs">
            <Megaphone size={14} />
          </span>
          <h2 className="text-xs sm:text-sm font-extrabold text-ink-900 dark:text-white tracking-tight">
            Information Portal
          </h2>

          {/* Priority Count Summary Pills */}
          <div className="flex items-center gap-1">
            {urgentCount > 0 && (
              <span className="rounded-full bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-500/40 px-2 py-0.5 text-[10px] font-extrabold text-red-700 dark:text-red-300">
                {urgentCount} Urgent
              </span>
            )}
            {mediumCount > 0 && (
              <span className="rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-500/40 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
                {mediumCount} Medium
              </span>
            )}
            {normalCount > 0 && (
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-500/40 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300">
                {normalCount} Normal
              </span>
            )}
            {unreadCount > 0 && (
              <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                {unreadCount} New
              </span>
            )}
          </div>

          {collapsed && currentAnn && (
            <span className="hidden md:inline-block max-w-md truncate text-xs text-ink-500 dark:text-slate-300 font-medium pl-1">
              — {currentAnn.title}: {currentAnn.message}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Carousel Pager when multiple announcements exist */}
          {!collapsed && announcements.length > 1 && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-ink-50/70 dark:bg-[#0b183d] px-1.5 py-0.5 text-[11px] font-bold text-ink-700 dark:text-slate-200">
              <button
                type="button"
                onClick={() => setActiveIndex((i) => (i - 1 + announcements.length) % announcements.length)}
                className="rounded-lg p-1 hover:bg-white dark:hover:bg-white/10 transition"
                title="Previous announcement"
              >
                <ChevronLeft size={13} />
              </button>
              <span className="px-1 tabular-nums">
                {activeIndex + 1} / {announcements.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveIndex((i) => (i + 1) % announcements.length)}
                className="rounded-lg p-1 hover:bg-white dark:hover:bg-white/10 transition"
                title="Next announcement"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          )}

          {canManage && (
            <Link
              to="/information-portal"
              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 hover:bg-blue-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition"
            >
              <Plus size={12} /> Post
            </Link>
          )}
          <Link
            to="/information-portal"
            className="inline-flex items-center gap-1 rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0d1c45] px-2.5 py-1 text-[11px] font-semibold text-ink-700 dark:text-slate-200 hover:bg-ink-50 transition"
          >
            Portal ({announcements.length}) <ChevronRight size={12} />
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="inline-flex items-center gap-1 rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0d1c45] px-2 py-1 text-[11px] font-semibold text-ink-600 dark:text-slate-300 hover:bg-ink-50 transition"
            title={collapsed ? 'Expand announcement preview' : 'Minimize bar so dashboard stays full-height'}
          >
            {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            <span className="hidden sm:inline">{collapsed ? 'Show' : 'Hide'}</span>
          </button>
        </div>
      </div>

      {/* Single Active Announcement Card (Never stacks vertically onto KPI cards) */}
      {!collapsed && (
        currentAnn ? (
          <AnnouncementCard
            key={currentAnn._id}
            announcement={currentAnn}
            currentUserId={user?._id}
            compact={true}
            allowReply={true}
            onAcknowledge={handleAcknowledge}
            acknowledgingId={ackLoadingId}
            onAnnouncementUpdated={(updated) => {
              setAnnouncements((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
            }}
          />
        ) : (
          <div className="rounded-xl border border-dashed border-ink-200 dark:border-[#1e3a73] py-3 text-center text-xs text-ink-400">
            No active announcements today. Click <strong>Post</strong> to inform your team.
          </div>
        )
      )}
    </section>
  );
}
