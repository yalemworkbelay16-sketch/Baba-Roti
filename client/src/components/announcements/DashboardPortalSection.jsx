import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, Plus, ChevronRight } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import AnnouncementCard from './AnnouncementCard';

export default function DashboardPortalSection({ compact = false }) {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState([]);
  const [ackLoadingId, setAckLoadingId] = useState(null);

  const canManage = ['admin', 'dev'].includes(String(user?.role || '').toLowerCase());

  const fetchPortal = useCallback(async () => {
    if (!user?._id) return;
    try {
      const res = await api.get('/announcements/portal', { params: { scope: 'feed' } });
      setAnnouncements(Array.isArray(res.data) ? res.data : []);
    } catch {
      // silent
    }
  }, [user?._id]);

  useEffect(() => {
    fetchPortal();
    const timer = setInterval(fetchPortal, 30000);
    const onRefresh = () => fetchPortal();
    window.addEventListener('announcements:refresh', onRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('announcements:refresh', onRefresh);
    };
  }, [fetchPortal]);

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

  const visible = announcements.slice(0, compact ? 2 : 3);
  const unreadCount = announcements.filter((a) => !a.isAcknowledged).length;

  return (
    <section className="rounded-3xl border border-ink-200/80 dark:border-[#1b2f5e] bg-white/90 dark:bg-[#07112b] p-4 sm:p-5 shadow-soft space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-xs">
            <Megaphone size={16} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-ink-900 dark:text-white tracking-tight">
                Information Portal
              </h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {unreadCount} New
                </span>
              )}
            </div>
            <p className="text-[11px] text-ink-500 dark:text-slate-400">
              Daily notices, urgent alerts &amp; direct mentions from Administration
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canManage && (
            <Link
              to="/information-portal"
              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition"
            >
              <Plus size={13} /> Post Notice
            </Link>
          )}
          <Link
            to="/information-portal"
            className="inline-flex items-center gap-1 rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0d1c45] px-3 py-1.5 text-xs font-semibold text-ink-700 dark:text-slate-200 hover:bg-ink-50 transition"
          >
            View All ({announcements.length}) <ChevronRight size={13} />
          </Link>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-200 dark:border-[#1e3a73] py-6 text-center text-xs text-ink-400">
          No active announcements today. Click <strong>Post Notice</strong> to inform your team.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((ann) => (
            <AnnouncementCard
              key={ann._id}
              announcement={ann}
              currentUserId={user?._id}
              compact={compact}
              onAcknowledge={handleAcknowledge}
              acknowledgingId={ackLoadingId}
            />
          ))}
        </div>
      )}
    </section>
  );
}
