import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Megaphone, Plus, Search, Users, UserCheck, AtSign, AlertOctagon,
  AlertTriangle, CheckCircle2, ShieldAlert, Pin, Calendar, X, Send, Sparkles,
  ChevronDown, Check, Award, Star, HelpCircle, Activity,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import AnnouncementCard, { PRIORITY_CONFIG, QUESTION_MOODS } from '../components/announcements/AnnouncementCard';
import { PortalMediaUploader } from '../components/announcements/PortalMediaGallery';
import { getLocalDateKey } from '../utils/dateTime';

const DAILY_TEMPLATES = [
  {
    label: "Today's Announcement",
    title: "Today's Announcement",
    priority: 'normal',
    message: 'Welcome to the system. Please ensure all daily activities are completed before the end of the working day.',
  },
  {
    label: 'Maintenance Notice',
    title: 'System Maintenance Notice',
    priority: 'medium',
    message: 'The system will undergo scheduled maintenance. Please save and finalize all pending vouchers in advance.',
  },
  {
    label: 'Urgent Action Alert',
    title: 'Urgent Operational Notice',
    priority: 'urgent',
    message: 'Immediate attention required from all assigned staff. Please review this notice and acknowledge before proceeding.',
  },
];

const AWARD_BADGES = [
  '⭐ System Master',
  '🚀 Fast Learner',
  '🤝 Team Star',
  '💎 Top Accuracy',
  '🌟 Employee of the Day',
];

const APPRECIATION_TEMPLATES = [
  {
    label: '🌟 System Mastery',
    badge: '⭐ System Master',
    build: (names) => ({
      title: `Certificate of Appreciation — Congratulations ${names}!`,
      message:
        `Dear ${names},\n\n` +
        `Congratulations! Management and the Baba Roti IT Support Team sincerely appreciate how quickly and accurately you have learned and mastered the **Baba Roti Stock & POS System**.\n\n` +
        `Your dedication to completing daily workflows properly, keeping records accurate, and helping colleagues succeed makes a real difference across our whole team.\n\n` +
        `**Keep up the outstanding work — you are setting a great example for everyone!**`,
    }),
  },
  {
    label: '🤝 Teamwork & Support',
    badge: '🤝 Team Star',
    build: (names) => ({
      title: `Team Appreciation Award — Thank You ${names}!`,
      message:
        `Dear ${names},\n\n` +
        `Thank you for your positive attitude, teamwork, and willingness to support your colleagues in using the system smoothly every day.\n\n` +
        `**Together we grow stronger and deliver the best service for our guests!**`,
    }),
  },
  {
    label: '🚀 Fast Learner',
    badge: '🚀 Fast Learner',
    build: (names) => ({
      title: `Fast Learner Recognition — Well Done ${names}!`,
      message:
        `Dear ${names},\n\n` +
        `We are proud of how fast you understood your role in the system and started working independently with confidence and accuracy.\n\n` +
        `**Keep learning, keep improving, and keep shining!**`,
    }),
  },
];

const QUESTION_STARTERS = [
  {
    label: '🤔 How do I…',
    mood: 'curious',
    title: 'Quick Question: How do I complete this step?',
    message: 'Hi team,\n\nCould someone guide me on the correct steps for:\n- ',
  },
  {
    label: '🆘 Need Urgent Help',
    mood: 'stuck',
    title: 'Need Help: Assistance required on daily task',
    message: 'Hi IT Support / Admin,\n\nI need quick assistance with:\n- What happened: \n- Please help when available.',
  },
  {
    label: '🐞 System Issue',
    mood: 'bug',
    title: 'System Issue / Error Notice',
    message: 'Hi Support Team,\n\nI noticed an issue while working on:\n- Page / Feature: \n- Details: ',
  },
  {
    label: '💡 Idea / Tip',
    mood: 'idea',
    title: 'Suggestion to Improve Workflow',
    message: 'Hi Management & Team,\n\nI would like to share a helpful suggestion:\n- ',
  },
];

const emptyDraft = (category = 'notice') => ({
  title: '',
  message: '',
  priority: 'normal',
  category,
  questionMood: category === 'question' ? 'curious' : '',
  questionStatus: category === 'question' ? 'open' : '',
  awardBadge: category === 'appreciation' ? '⭐ System Master' : '',
  honorees: [],
  audienceType: 'all',
  targetUsers: [],
  mentions: [],
  attachments: [],
  requireAcknowledge: false,
  showOnLogin: category !== 'question',
  pinned: false,
  activeDate: getLocalDateKey(),
});

function StaffMultiSelectDropdown({
  label,
  icon: Icon = Users,
  placeholder = 'Select employee(s)…',
  staffList = [],
  selectedIds = [],
  onToggle,
  onClear,
  accentCls = 'border-ink-200 dark:border-[#1e3a73] focus:border-blue-500',
  chipCls = 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-950/60 dark:text-blue-200',
  mentionPrefix = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const selectedStaff = staffList.filter((s) => selectedIds.includes(String(s._id)));
  const filtered = staffList.filter((s) =>
    `${s.name} ${s.role || ''} ${s.department || ''}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="relative space-y-1.5" ref={boxRef}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-700 dark:text-slate-200">
          <Icon size={13} />
          {label} ({selectedIds.length})
        </span>
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] font-semibold text-rose-600 hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Dropdown Trigger */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white dark:bg-[#0b183d] px-3 py-2 text-left text-xs transition ${accentCls}`}
      >
        <span className="truncate font-medium text-ink-700 dark:text-slate-200">
          {selectedStaff.length === 0 ? (
            <span className="text-ink-400">{placeholder}</span>
          ) : selectedStaff.length <= 2 ? (
            selectedStaff.map((s) => (mentionPrefix ? `@${s.name}` : s.name)).join(', ')
          ) : (
            `${selectedStaff.slice(0, 2).map((s) => (mentionPrefix ? `@${s.name}` : s.name)).join(', ')} +${selectedStaff.length - 2} more`
          )}
        </span>
        <ChevronDown size={15} className={`shrink-0 text-ink-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* Selected Chips (only shown for selected staff) */}
      {selectedStaff.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {selectedStaff.map((s) => (
            <span
              key={s._id}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${chipCls}`}
            >
              <span>{mentionPrefix ? `@${s.name}` : s.name}</span>
              <button
                type="button"
                onClick={() => onToggle(s)}
                className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                title={`Remove ${s.name}`}
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Dropdown Panel */}
      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1 rounded-2xl border border-ink-200 dark:border-[#24448a] bg-white dark:bg-[#091638] shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-ink-100 dark:border-[#1b2f5e] bg-ink-50/60 dark:bg-[#061029]">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type employee name, role, or department…"
                className="w-full rounded-lg border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-400">No matching staff found.</p>
            ) : (
              filtered.map((s) => {
                const checked = selectedIds.includes(String(s._id));
                return (
                  <button
                    key={s._id}
                    type="button"
                    onClick={() => onToggle(s)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${checked
                      ? 'bg-blue-50 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200 font-semibold'
                      : 'text-ink-700 dark:text-slate-200 hover:bg-ink-50 dark:hover:bg-white/5'
                      }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-ink-300 dark:border-slate-500 bg-white dark:bg-transparent'
                          }`}
                      >
                        {checked && <Check size={11} />}
                      </span>
                      <span className="truncate font-semibold">
                        {mentionPrefix ? `@${s.name}` : s.name}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-md bg-ink-100 dark:bg-[#112456] px-1.5 py-0.5 text-[10px] text-ink-500 dark:text-slate-300">
                      {s.role}{s.department ? ` · ${s.department}` : ''}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function InformationPortal() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight') || '';
  const askParam = searchParams.get('ask') === '1';

  const canManage = ['admin', 'dev', 'operation_manager'].includes(String(user?.role || '').toLowerCase());

  const [announcements, setAnnouncements] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState('all'); // 'all' | 'urgent' | 'medium' | 'normal' | 'mentioned' | 'archived'
  const [search, setSearch] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [inlineMentionQuery, setInlineMentionQuery] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [acknowledgingId, setAcknowledgingId] = useState(null);
  const [activityMonitorOpen, setActivityMonitorOpen] = useState(false);
  const [activityStatus, setActivityStatus] = useState(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityPosting, setActivityPosting] = useState(false);
  const [activityNote, setActivityNote] = useState('');
  const [activityFeedback, setActivityFeedback] = useState('');
  const textareaRef = useRef(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const scope = canManage ? 'manage' : 'feed';
      const [annRes, staffRes] = await Promise.all([
        api.get('/announcements/portal', { params: { scope } }),
        canManage ? api.get('/announcements/staff-options') : api.get('/announcements/chat-staff'),
      ]);
      setAnnouncements(Array.isArray(annRes.data) ? annRes.data : []);
      setStaffList(Array.isArray(staffRes.data) ? staffRes.data : []);
    } catch {
      if (!silent) setAnnouncements([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [canManage]);

  const loadActivityStatus = useCallback(async (daysOverride) => {
    if (!canManage) return;
    setActivityLoading(true);
    try {
      const res = await api.get('/announcements/inactive-users', {
        params: daysOverride ? { days: daysOverride } : {},
      });
      setActivityStatus(res.data);
    } catch {
      // ignore
    } finally {
      setActivityLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    loadData(false);
    loadActivityStatus();
    const timer = setInterval(() => loadData(true), 10000);
    const onRefresh = () => loadData(true);
    window.addEventListener('announcements:refresh', onRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('announcements:refresh', onRefresh);
    };
  }, [loadData, loadActivityStatus]);

  const handleToggleAutoActivity = async () => {
    if (!activityStatus) return;
    try {
      const res = await api.put('/announcements/activity-reminder/settings', {
        enabled: !activityStatus.enabled,
      });
      setActivityStatus((prev) => (prev ? { ...prev, enabled: res.data.enabled } : prev));
    } catch { }
  };

  const handleChangeActivityDays = async (days) => {
    try {
      const res = await api.put('/announcements/activity-reminder/settings', { days: Number(days) });
      await loadActivityStatus(res.data.days);
    } catch { }
  };

  const handlePostActivityReminder = async () => {
    setActivityPosting(true);
    setActivityFeedback('');
    try {
      const res = await api.post('/announcements/activity-reminder', {
        days: activityStatus?.thresholdDays || 2,
        customMessage: activityNote,
      });
      if (res.data?.posted && res.data?.announcement) {
        setAnnouncements((prev) => [res.data.announcement, ...prev]);
        setActivityNote('');
        setActivityFeedback(
          `✅ Posted reminder for ${res.data.flaggedCount} staff${res.data.telegramSent ? ` (${res.data.telegramSent} Telegram DMs sent)` : ''}!`
        );
      } else {
        setActivityFeedback(res.data?.message || 'All staff are active!');
      }
    } catch (err) {
      setActivityFeedback(err?.response?.data?.message || 'Failed to post activity reminder.');
    } finally {
      setActivityPosting(false);
    }
  };

  // Stats
  const stats = useMemo(() => {
    const active = announcements.filter((a) => a.isActive !== false);
    const isSpecial = (c) => c === 'appreciation' || c === 'question' || c === 'activity_reminder' || c === 'weekly_digest';
    const urgent = active.filter((a) => a.priority === 'urgent' && !isSpecial(a.category)).length;
    const medium = active.filter((a) => a.priority === 'medium' && !isSpecial(a.category)).length;
    const normal = active.filter((a) => a.priority === 'normal' && !isSpecial(a.category)).length;
    const appreciation = active.filter((a) => a.category === 'appreciation').length;
    const question = active.filter((a) => a.category === 'question').length;
    const unread = active.filter((a) => !a.isAcknowledged).length;
    return { total: active.length, urgent, medium, normal, appreciation, question, unread };
  }, [announcements]);

  // Filtered list
  const displayed = useMemo(() => {
    return announcements.filter((a) => {
      if (priorityFilter === 'archived') {
        if (a.isActive !== false) return false;
      } else {
        if (a.isActive === false) return false;
        if (priorityFilter === 'appreciation') {
          if (a.category !== 'appreciation') return false;
        } else if (priorityFilter === 'question') {
          if (a.category !== 'question') return false;
        } else if (priorityFilter === 'activity_reminder') {
          if (a.category !== 'activity_reminder') return false;
        } else if (priorityFilter === 'weekly_digest') {
          if (a.category !== 'weekly_digest') return false;
        } else if (priorityFilter === 'mentioned') {
          if (!a.isMentioned && !a.isTargeted && !a.isHonoree) return false;
        } else if (priorityFilter !== 'all') {
          if (a.category === 'appreciation' || a.category === 'question' || a.category === 'activity_reminder' || a.category === 'weekly_digest' || a.priority !== priorityFilter) {
            return false;
          }
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${a.title || ''} ${a.message || ''} ${a.postedByName || ''} ${a.awardBadge || ''} ${a.questionMood || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [announcements, priorityFilter, search]);

  const openNewComposer = useCallback((category = 'notice') => {
    setEditingId(null);
    setDraft(emptyDraft(category));
    setError('');
    setComposerOpen(true);
  }, []);

  useEffect(() => {
    if (askParam) {
      openNewComposer('question');
    }
  }, [askParam, openNewComposer]);

  const applyAppreciationForHonorees = (honoreeIds, tplIndex = 0, currentDraft) => {
    const chosen = staffList.filter((s) => honoreeIds.includes(String(s._id)));
    const namesText = chosen.length
      ? chosen.map((s) => `@${s.name}`).join(', ')
      : 'Team Star';
    const tpl = APPRECIATION_TEMPLATES[tplIndex] || APPRECIATION_TEMPLATES[0];
    const built = tpl.build(namesText);
    return {
      ...currentDraft,
      category: 'appreciation',
      priority: 'normal',
      awardBadge: currentDraft.awardBadge || tpl.badge,
      honorees: honoreeIds,
      mentions: Array.from(new Set([...(currentDraft.mentions || []), ...honoreeIds])),
      title: built.title,
      message: built.message,
    };
  };

  const toggleHonoreeUser = (staff) => {
    const id = String(staff._id);
    setDraft((d) => {
      const exists = (d.honorees || []).includes(id);
      const nextHonorees = exists ? d.honorees.filter((x) => x !== id) : [...(d.honorees || []), id];
      return applyAppreciationForHonorees(nextHonorees, 0, d);
    });
  };

  const handleEdit = (ann) => {
    setEditingId(ann._id);
    setDraft({
      title: ann.title || '',
      message: ann.message || '',
      priority: ann.priority || 'normal',
      category: ann.category || 'notice',
      questionMood: ann.questionMood || 'curious',
      questionStatus: ann.questionStatus || 'open',
      awardBadge: ann.awardBadge || '',
      honorees: (ann.honorees || []).map((u) => String(u._id || u)),
      audienceType: ann.audienceType || 'all',
      targetUsers: (ann.targetUsers || []).map((u) => String(u._id || u)),
      mentions: (ann.mentions || []).map((u) => String(u._id || u)),
      attachments: Array.isArray(ann.attachments) ? ann.attachments : [],
      requireAcknowledge: Boolean(ann.requireAcknowledge),
      showOnLogin: ann.showOnLogin !== false,
      pinned: Boolean(ann.pinned),
      activeDate: ann.activeDate || getLocalDateKey(),
    });
    setError('');
    setComposerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };


  const toggleTargetUser = (uid) => {
    const id = String(uid);
    setDraft((d) => {
      const exists = d.targetUsers.includes(id);
      return {
        ...d,
        targetUsers: exists ? d.targetUsers.filter((x) => x !== id) : [...d.targetUsers, id],
      };
    });
  };

  const toggleMentionUser = (staff) => {
    const id = String(staff._id);
    setDraft((d) => {
      const exists = d.mentions.includes(id);
      const nextMentions = exists ? d.mentions.filter((x) => x !== id) : [...d.mentions, id];
      let nextMsg = d.message;
      if (!exists && !d.message.toLowerCase().includes(`@${staff.name.toLowerCase()}`)) {
        nextMsg = `${d.message ? `${d.message.trimEnd()} ` : ''}@${staff.name} `;
      }
      return { ...d, mentions: nextMentions, message: nextMsg };
    });
  };

  const handleMessageChange = (val) => {
    setDraft((d) => ({ ...d, message: val }));
    const cursorPos = textareaRef.current?.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([A-Za-z0-9_ ]{0,25})$/);
    if (match) {
      setInlineMentionQuery(match[1].toLowerCase());
    } else {
      setInlineMentionQuery(null);
    }
  };

  const insertInlineMention = (staff) => {
    const val = draft.message;
    const cursorPos = textareaRef.current?.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursorPos);
    const afterCursor = val.slice(cursorPos);
    const replaced = beforeCursor.replace(/@([A-Za-z0-9_ ]{0,25})$/, `@${staff.name} `);
    const id = String(staff._id);
    setDraft((d) => ({
      ...d,
      message: `${replaced}${afterCursor}`,
      mentions: d.mentions.includes(id) ? d.mentions : [...d.mentions, id],
    }));
    setInlineMentionQuery(null);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (!draft.title.trim() || !draft.message.trim()) {
      setError(draft.category === 'question' ? 'Question subject and details are required.' : 'Title and message are required.');
      return;
    }
    if (draft.category === 'appreciation' && (draft.honorees || []).length === 0 && draft.mentions.length === 0) {
      setError('Please select at least 1 employee to appreciate.');
      return;
    }
    if (draft.category !== 'question' && draft.audienceType === 'specific' && draft.targetUsers.length === 0 && draft.mentions.length === 0 && (draft.honorees || []).length === 0) {
      setError('Select at least 1 staff member when posting to specific staff.');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/announcements/${editingId}`, draft);
      } else {
        await api.post('/announcements', draft);
      }
      setComposerOpen(false);
      setEditingId(null);
      setDraft(emptyDraft());
      await loadData();
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const handleAcknowledge = async (ann) => {
    setAcknowledgingId(ann._id);
    try {
      await api.post(`/announcements/${ann._id}/acknowledge`);
      await loadData();
      window.dispatchEvent(new CustomEvent('announcements:refresh'));
    } finally {
      setAcknowledgingId(null);
    }
  };

  const handleDelete = async (ann) => {
    if (!confirm(`Delete announcement "${ann.title}"?`)) return;
    await api.delete(`/announcements/${ann._id}`);
    loadData();
    window.dispatchEvent(new CustomEvent('announcements:refresh'));
  };

  const handleToggleActive = async (ann) => {
    await api.put(`/announcements/${ann._id}`, { isActive: ann.isActive === false });
    loadData();
  };

  const handleTogglePin = async (ann) => {
    await api.put(`/announcements/${ann._id}`, { pinned: !ann.pinned });
    loadData();
  };

  const inlineMentionMatches =
    inlineMentionQuery !== null
      ? staffList
        .filter((s) => s.name.toLowerCase().includes(inlineMentionQuery))
        .slice(0, 6)
      : [];

  const previewTargetUsers = staffList.filter((s) => draft.targetUsers.includes(String(s._id)));
  const previewMentions = staffList.filter((s) => draft.mentions.includes(String(s._id)));
  const previewHonorees = staffList.filter((s) => (draft.honorees || []).includes(String(s._id)));

  return (
    <div className="space-y-5 pb-8">
      {/* ── Strong Hero Portal Header ── */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#071538] via-[#102a69] to-[#1d4ed8] p-5 sm:p-6 text-white shadow-xl">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-sky-400/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-amber-400/15 blur-2xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xs shadow-inner">
              <Megaphone size={24} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                  Information Portal
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-pulse" />
                  Live · Auto-Refresh 10s
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-blue-100/90 mt-1">
                Daily announcements, urgent alerts, photos, videos, documents &amp; live staff chat · <span className="font-bold text-violet-200">Ask your own questions anytime</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (composerOpen && !editingId && draft.category === 'question' ? setComposerOpen(false) : openNewComposer('question'))}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-pink-500 hover:from-violet-400 hover:to-pink-400 text-white px-4 py-2.5 text-sm font-extrabold shadow-lg transition shrink-0"
            >
              {composerOpen && !editingId && draft.category === 'question' ? <X size={16} /> : <HelpCircle size={16} />}
              <span>{composerOpen && !editingId && draft.category === 'question' ? 'Close Question' : 'Ask a Question'}</span>
            </button>

            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setActivityMonitorOpen((o) => !o)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-white px-4 py-2.5 text-sm font-extrabold shadow-lg transition shrink-0"
                >
                  <Activity size={16} />
                  <span>
                    Activity Monitor
                    {activityStatus?.allFlagged?.length > 0 ? ` (${activityStatus.allFlagged.length})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewComposer('appreciation')}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-amber-950 px-4 py-2.5 text-sm font-extrabold shadow-lg transition shrink-0"
                >
                  <Award size={16} />
                  <span>Send Appreciation</span>
                </button>
                <button
                  type="button"
                  onClick={() => (composerOpen && !editingId && draft.category === 'notice' ? setComposerOpen(false) : openNewComposer('notice'))}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white text-blue-900 hover:bg-blue-50 px-4 py-2.5 text-sm font-extrabold shadow-lg transition shrink-0"
                >
                  {composerOpen && !editingId && draft.category === 'notice' ? <X size={16} /> : <Plus size={16} />}
                  <span>{composerOpen && !editingId && draft.category === 'notice' ? 'Close Composer' : 'Post Announcement'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── KPI Summary Pills ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl border-2 border-red-400/70 bg-red-50/70 dark:bg-[#1a0b12] p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-red-700 dark:text-red-300">
            <span>Urgent Alerts</span>
            <AlertOctagon size={15} />
          </div>
          <p className="mt-1.5 text-2xl font-black text-red-900 dark:text-red-100">{stats.urgent}</p>
        </div>
        <div className="rounded-2xl border-2 border-amber-400/80 bg-amber-50/70 dark:bg-[#191408] p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-300">
            <span>Medium Notices</span>
            <AlertTriangle size={15} />
          </div>
          <p className="mt-1.5 text-2xl font-black text-amber-900 dark:text-amber-100">{stats.medium}</p>
        </div>
        <div className="rounded-2xl border-2 border-emerald-400/80 bg-emerald-50/70 dark:bg-[#071812] p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <span>Normal Updates</span>
            <CheckCircle2 size={15} />
          </div>
          <p className="mt-1.5 text-2xl font-black text-emerald-900 dark:text-emerald-100">{stats.normal}</p>
        </div>
        <div className="rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-[#261a05] dark:to-[#181506] p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-300">
            <span>Appreciations</span>
            <Award size={15} />
          </div>
          <p className="mt-1.5 text-2xl font-black text-amber-950 dark:text-amber-100">{stats.appreciation}</p>
        </div>
        <div className="rounded-2xl border-2 border-violet-400/80 bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-[#190e2e] dark:to-[#120b24] p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-violet-700 dark:text-violet-300">
            <span>Staff Questions</span>
            <HelpCircle size={15} />
          </div>
          <p className="mt-1.5 text-2xl font-black text-violet-950 dark:text-violet-100">{stats.question}</p>
        </div>
        <div className="rounded-2xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#08132e] p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-ink-500 dark:text-slate-300">
            <span>Needs Read</span>
            <ShieldAlert size={15} className="text-blue-600" />
          </div>
          <p className="mt-1.5 text-2xl font-black text-ink-900 dark:text-white">{stats.unread}</p>
        </div>
      </div>

      {/* ── Admin/Dev Activity & Login Monitor Panel ── */}
      {canManage && activityMonitorOpen && (
        <div className="rounded-3xl border-2 border-cyan-400/80 bg-gradient-to-br from-cyan-50/90 via-white to-indigo-50/70 dark:from-[#062030] dark:via-[#081430] dark:to-[#111336] p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-white shadow-sm">
                <Activity size={18} />
              </div>
              <div>
                <h2 className="text-base font-black text-cyan-950 dark:text-cyan-100">
                  Staff Login &amp; Activity Monitor
                </h2>
                <p className="text-xs text-ink-600 dark:text-slate-300">
                  Detects staff who have never logged in or haven&apos;t opened the system recently, and auto-posts an attractive reminder.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleAutoActivity}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${activityStatus?.enabled !== false
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
              >
                <CheckCircle2 size={13} />
                <span>Auto-Post: {activityStatus?.enabled !== false ? 'ON (Daily)' : 'OFF'}</span>
              </button>

              <select
                value={activityStatus?.thresholdDays || 2}
                onChange={(e) => handleChangeActivityDays(e.target.value)}
                className="rounded-xl border border-cyan-300 dark:border-cyan-500/40 bg-white dark:bg-[#0b183d] px-2.5 py-1.5 text-xs font-bold text-ink-800 dark:text-slate-100 outline-none"
              >
                <option value={1}>Inactive ≥ 1 day</option>
                <option value={2}>Inactive ≥ 2 days</option>
                <option value={3}>Inactive ≥ 3 days</option>
                <option value={7}>Inactive ≥ 7 days</option>
              </select>

              <button
                type="button"
                onClick={() => setActivityMonitorOpen(false)}
                className="rounded-xl border border-ink-200 dark:border-white/15 px-2.5 py-1.5 text-xs font-bold text-ink-500 hover:bg-white"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {activityLoading ? (
            <p className="text-xs text-ink-500 dark:text-slate-300">Checking staff login &amp; activity…</p>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-white/80 dark:bg-black/20 p-3">
                  <p className="text-xs font-extrabold text-rose-700 dark:text-rose-300 mb-2">
                    🔒 Never Logged In ({activityStatus?.neverLoggedIn?.length || 0})
                  </p>
                  {(activityStatus?.neverLoggedIn || []).length === 0 ? (
                    <p className="text-xs text-ink-400">Everyone has logged in at least once!</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activityStatus.neverLoggedIn.map((u) => (
                        <span
                          key={u._id}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-950/60 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 dark:text-rose-200"
                        >
                          {u.name} <span className="opacity-70 text-[10px]">({u.role})</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-white/80 dark:bg-black/20 p-3">
                  <p className="text-xs font-extrabold text-amber-700 dark:text-amber-300 mb-2">
                    ⏳ Inactive {activityStatus?.thresholdDays || 2}+ Days ({activityStatus?.inactive?.length || 0})
                  </p>
                  {(activityStatus?.inactive || []).length === 0 ? (
                    <p className="text-xs text-ink-400">No inactive staff in this window.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activityStatus.inactive.map((u) => (
                        <span
                          key={u._id}
                          className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200"
                        >
                          {u.name} <span className="opacity-75 text-[10px]">({u.daysInactive}d ago)</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <input
                  value={activityNote}
                  onChange={(e) => setActivityNote(e.target.value)}
                  placeholder="Optional custom note (or leave empty for default attractive reminder message)…"
                  className="flex-1 rounded-xl border border-cyan-200 dark:border-cyan-500/40 bg-white dark:bg-[#0b183d] px-3 py-2 text-xs outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  disabled={activityPosting || (activityStatus?.allFlagged?.length || 0) === 0}
                  onClick={handlePostActivityReminder}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white px-4 py-2 text-xs font-extrabold shadow-md transition disabled:opacity-50 shrink-0"
                >
                  <Send size={13} />
                  <span>{activityPosting ? 'Posting…' : 'Post Reminder Now'}</span>
                </button>
              </div>
              {activityFeedback && (
                <p className="text-xs font-bold text-cyan-800 dark:text-cyan-200">{activityFeedback}</p>
              )}
            </>
          )}
        </div>
      )}

      {/* ── Composer (Notices & Appreciation for Admin/Dev; Question Mood Composer for ALL Staff) ── */}
      {(canManage || draft.category === 'question') && composerOpen && (
        <form
          onSubmit={handleSave}
          className={`rounded-3xl border p-5 shadow-soft space-y-4 ${draft.category === 'appreciation'
            ? 'border-2 border-amber-400 bg-gradient-to-br from-amber-50/60 via-white to-yellow-50/40 dark:from-[#1f1606] dark:via-[#08132e] dark:to-[#08132e]'
            : draft.category === 'question'
              ? 'border-2 border-violet-400 bg-gradient-to-br from-violet-50/75 via-white to-sky-50/60 dark:from-[#170d2e] dark:via-[#08132e] dark:to-[#07182d]'
              : 'border-blue-200 dark:border-[#224285] bg-white dark:bg-[#08132e]'
            }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-ink-100 dark:border-[#1b2f5e]">
            <div className="flex flex-wrap items-center gap-2.5">
              {canManage ? (
                <div className="inline-flex flex-wrap rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-ink-50 dark:bg-[#0b183d] p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, category: 'notice', honorees: [] }))}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${draft.category === 'notice' ? 'bg-blue-600 text-white shadow-xs' : 'text-ink-600 dark:text-slate-300'
                      }`}
                  >
                    <Megaphone size={13} /> Daily Notice
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((d) => applyAppreciationForHonorees(d.honorees || [], 0, d))}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${draft.category === 'appreciation' ? 'bg-amber-500 text-amber-950 shadow-xs font-extrabold' : 'text-ink-600 dark:text-slate-300'
                      }`}
                  >
                    <Award size={13} /> Staff Appreciation
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, category: 'question', questionMood: d.questionMood || 'curious', questionStatus: d.questionStatus || 'open', showOnLogin: false, requireAcknowledge: false, pinned: false }))}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${draft.category === 'question' ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-xs font-extrabold' : 'text-ink-600 dark:text-slate-300'
                      }`}
                  >
                    <HelpCircle size={13} /> Ask Question
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs">
                  <HelpCircle size={14} /> Ask Your Question
                </span>
              )}
              <h2 className="text-sm sm:text-base font-extrabold text-ink-900 dark:text-white">
                {editingId
                  ? (draft.category === 'appreciation' ? 'Edit Appreciation Award' : draft.category === 'question' ? 'Edit Your Question' : 'Edit Daily Announcement')
                  : (draft.category === 'appreciation' ? 'Prepare Staff Appreciation Award' : draft.category === 'question' ? 'Ask Support or Team a Question' : 'Compose Daily Announcement')}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {draft.category === 'appreciation' ? (
                APPRECIATION_TEMPLATES.map((tpl, idx) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => setDraft((d) => applyAppreciationForHonorees(d.honorees || [], idx, d))}
                    className="rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 transition"
                  >
                    {tpl.label}
                  </button>
                ))
              ) : draft.category === 'question' ? (
                QUESTION_STARTERS.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        questionMood: tpl.mood,
                        title: tpl.title,
                        message: tpl.message,
                      }))
                    }
                    className="rounded-lg border border-violet-300 dark:border-violet-500/40 bg-violet-50 dark:bg-violet-950/50 px-2.5 py-1 text-[11px] font-bold text-violet-900 dark:text-violet-200 hover:bg-violet-100 transition"
                  >
                    {tpl.label}
                  </button>
                ))
              ) : (
                DAILY_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        title: tpl.title,
                        message: tpl.message,
                        priority: tpl.priority,
                        requireAcknowledge: tpl.priority === 'urgent',
                      }))
                    }
                    className="rounded-lg border border-ink-200 dark:border-[#1e3a73] bg-ink-50 dark:bg-[#0d1c45] px-2.5 py-1 text-[11px] font-semibold text-ink-700 dark:text-slate-200 hover:bg-blue-50 hover:text-blue-700 transition"
                  >
                    {tpl.label}
                  </button>
                ))
              )}
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
              <X size={14} /> {error}
            </div>
          )}

          {/* Appreciation Honoree Picker / Question Mood Selector / Notice Priority */}
          {draft.category === 'appreciation' ? (
            <div className="rounded-2xl border-2 border-amber-300/80 dark:border-amber-500/40 bg-amber-50/60 dark:bg-[#1a1306] p-4 space-y-3">
              <StaffMultiSelectDropdown
                label="Select Employee(s) to Appreciate *"
                icon={Award}
                placeholder="Click & select staff member(s) who mastered the system…"
                staffList={staffList}
                selectedIds={draft.honorees || []}
                onToggle={(s) => toggleHonoreeUser(s)}
                onClear={() => setDraft((d) => applyAppreciationForHonorees([], 0, d))}
                accentCls="border-amber-300 dark:border-amber-500/50 focus:border-amber-500"
                chipCls="border-amber-400 bg-amber-400 text-amber-950 font-bold"
              />
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Star size={13} /> Recognition Badge
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AWARD_BADGES.map((badge) => {
                    const active = draft.awardBadge === badge;
                    return (
                      <button
                        key={badge}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, awardBadge: badge }))}
                        className={`rounded-full border px-3 py-1 text-xs font-bold transition ${active
                          ? 'border-amber-500 bg-amber-500 text-amber-950 shadow-2xs'
                          : 'border-amber-300/70 dark:border-amber-500/40 bg-white dark:bg-[#0b183d] text-amber-800 dark:text-amber-200 hover:bg-amber-100'
                          }`}
                      >
                        {badge}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : draft.category === 'question' ? (
            <div>
              <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-violet-900 dark:text-violet-200">
                <Sparkles size={13} className="text-fuchsia-500" />
                Choose Your Question Mood &amp; Style *
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {Object.values(QUESTION_MOODS).map((m) => {
                  const selected = (draft.questionMood || 'curious') === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, questionMood: m.key }))}
                      className={`group flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition ${selected
                        ? m.activeOptionCls
                        : 'border-ink-200 dark:border-[#1e3a73] bg-white/90 dark:bg-[#0c1b42] text-ink-600 dark:text-slate-300 hover:border-violet-300 hover:bg-violet-50/40 dark:hover:bg-[#121f4a]'
                        }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-xl leading-none transition-transform group-hover:scale-110">{m.emoji}</span>
                        {selected && (
                          <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
                        )}
                      </div>
                      <p className="text-xs font-extrabold leading-tight mt-0.5">{m.label}</p>
                      <p className="text-[10.5px] opacity-80 leading-snug">{m.tagline}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Priority Level Cards (Notice Mode) */
            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink-600 dark:text-slate-300">
                Priority &amp; Border Style *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { key: 'urgent', title: 'Urgent Alert', desc: 'Red border + Login enforcement', active: 'border-2 border-red-500 bg-red-50 dark:bg-[#1f0b12] text-red-800 dark:text-red-200' },
                  { key: 'medium', title: 'Medium Notice', desc: 'Yellow border + Highlighted', active: 'border-2 border-amber-400 bg-amber-50 dark:bg-[#1b1507] text-amber-900 dark:text-amber-200' },
                  { key: 'normal', title: 'Normal Update', desc: 'Green border + Daily brief', active: 'border-2 border-emerald-500 bg-emerald-50 dark:bg-[#071a13] text-emerald-900 dark:text-emerald-200' },
                ].map((opt) => {
                  const cfg = PRIORITY_CONFIG[opt.key];
                  const Icon = cfg.icon;
                  const selected = draft.priority === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          priority: opt.key,
                          requireAcknowledge: opt.key === 'urgent' ? true : d.requireAcknowledge,
                        }))
                      }
                      className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${selected
                        ? opt.active
                        : 'border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0c1b42] text-ink-600 dark:text-slate-300 hover:bg-ink-50'
                        }`}
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${cfg.iconBgCls}`}>
                        <Icon size={16} />
                      </span>
                      <div>
                        <p className="text-xs font-extrabold">{opt.title}</p>
                        <p className="text-[10.5px] opacity-80">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Title + Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-ink-600 dark:text-slate-300">
                {draft.category === 'question' ? 'Question Subject *' : 'Announcement Title *'}
              </label>
              <input
                required
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                placeholder={
                  draft.category === 'question'
                    ? 'e.g. How do I edit a kitchen production recipe?'
                    : "e.g. Today's Announcement"
                }
                className="w-full rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] px-3 py-2 text-sm font-medium outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-ink-600 dark:text-slate-300">
                <Calendar size={12} /> Active Date
              </label>
              <input
                type="date"
                value={draft.activeDate}
                onChange={(e) => setDraft((d) => ({ ...d, activeDate: e.target.value }))}
                className="w-full rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Audience Selection: All Employees vs Specific Staff (1, 2, or more) */}
          <div className="rounded-2xl border border-ink-200/80 dark:border-[#1e3a73] bg-ink-50/40 dark:bg-[#050e24] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-ink-700 dark:text-slate-200">
                {draft.category === 'question' ? 'Who Can See Your Question? *' : 'Target Audience *'}
              </label>
              <div className="inline-flex rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] p-0.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, audienceType: 'all', targetUsers: [] }))}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${draft.audienceType === 'all' ? 'bg-blue-600 text-white' : 'text-ink-600 dark:text-slate-300'
                    }`}
                >
                  <Users size={13} /> {draft.category === 'question' ? 'Public Q&A (All Staff)' : 'All Employees'}
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, audienceType: 'specific' }))}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${draft.audienceType === 'specific' ? 'bg-blue-600 text-white' : 'text-ink-600 dark:text-slate-300'
                    }`}
                >
                  <UserCheck size={13} /> {draft.category === 'question' ? `Private to Support (${draft.targetUsers.length})` : `Specific Staff (${draft.targetUsers.length})`}
                </button>
              </div>
            </div>

            {draft.audienceType === 'specific' && (
              <StaffMultiSelectDropdown
                label="Selected Staff"
                icon={UserCheck}
                placeholder="Select 1, 2, or multiple staff members…"
                staffList={staffList}
                selectedIds={draft.targetUsers}
                onToggle={(s) => toggleTargetUser(s._id)}
                onClear={() => setDraft((d) => ({ ...d, targetUsers: [] }))}
              />
            )}
          </div>

          {/* Message + Inline @Mention Autocomplete */}
          <div className="relative space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-ink-600 dark:text-slate-300">
                {draft.category === 'question' ? 'Question Details *' : 'Message *'}{' '}
                <span className="font-normal text-ink-400">(type <code>@</code> to mention an employee or support)</span>
              </label>
            </div>
            <textarea
              ref={textareaRef}
              required
              rows={3}
              value={draft.message}
              onChange={(e) => handleMessageChange(e.target.value)}
              placeholder={
                draft.category === 'question'
                  ? 'Describe your question clearly… Type @Name to direct it to IT Support or a colleague, and attach screenshots if helpful.'
                  : 'Write your daily announcement here… Type @Name to mention an employee directly.'
              }
              className="w-full rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
            />
            {inlineMentionMatches.length > 0 && (
              <div className="absolute left-0 z-20 w-72 rounded-2xl border border-blue-200 dark:border-[#254b96] bg-white dark:bg-[#0b183d] shadow-xl p-1.5 space-y-0.5">
                <p className="px-2 py-1 text-[10px] font-bold uppercase text-ink-400">Mention Employee</p>
                {inlineMentionMatches.map((s) => (
                  <button
                    key={s._id}
                    type="button"
                    onClick={() => insertInlineMention(s)}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-blue-50 dark:hover:bg-blue-950/60"
                  >
                    <span className="font-bold text-ink-800 dark:text-white">@{s.name}</span>
                    <span className="text-[10px] text-ink-400">{s.role}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Compact @Mention Employee Dropdown */}
            <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/20 p-3">
              <StaffMultiSelectDropdown
                label="Mention Employee(s)"
                icon={AtSign}
                placeholder="Select employee(s) to @mention from dropdown…"
                staffList={staffList}
                selectedIds={draft.mentions}
                onToggle={(s) => toggleMentionUser(s)}
                onClear={() => setDraft((d) => ({ ...d, mentions: [] }))}
                accentCls="border-indigo-200 dark:border-indigo-500/40 focus:border-indigo-500"
                chipCls="border-indigo-200 bg-indigo-600 text-white dark:border-indigo-500/40 dark:bg-indigo-600 dark:text-white"
                mentionPrefix={true}
              />
            </div>

            {/* Photos, Videos & Files Upload */}
            <PortalMediaUploader
              attachments={draft.attachments || []}
              onChange={(atts) => setDraft((d) => ({ ...d, attachments: atts }))}
            />
          </div>

          {/* Enforcement & Display Options (Admin / Notice & Appreciation only) */}
          {canManage && draft.category !== 'question' && (
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showOnLogin}
                  onChange={(e) => setDraft((d) => ({ ...d, showOnLogin: e.target.checked }))}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                Show Notification Popup on Login &amp; Dashboard
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.requireAcknowledge || draft.priority === 'urgent'}
                  disabled={draft.priority === 'urgent'}
                  onChange={(e) => setDraft((d) => ({ ...d, requireAcknowledge: e.target.checked }))}
                  className="h-4 w-4 rounded accent-red-600"
                />
                Enforce Mandatory Acknowledgement (blocks until acknowledged)
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.pinned}
                  onChange={(e) => setDraft((d) => ({ ...d, pinned: e.target.checked }))}
                  className="h-4 w-4 rounded accent-amber-500"
                />
                <Pin size={12} /> Pin to Top
              </label>
            </div>
          )}

          {/* Live Card Preview */}
          {(draft.title.trim() || draft.message.trim() || (draft.attachments || []).length > 0 || draft.category === 'question') && (
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Live Preview</p>
              <AnnouncementCard
                announcement={{
                  _id: 'preview',
                  title: draft.title || (draft.category === 'question' ? 'Your Question Subject' : 'Preview Title'),
                  message: draft.message || (draft.category === 'question' ? 'Your question details will appear here with your chosen mood card…' : 'Announcement message preview…'),
                  priority: draft.priority,
                  category: draft.category,
                  questionMood: draft.questionMood,
                  questionStatus: draft.questionStatus || 'open',
                  awardBadge: draft.awardBadge,
                  honorees: previewHonorees,
                  audienceType: draft.audienceType,
                  targetUsers: previewTargetUsers,
                  mentions: previewMentions,
                  attachments: draft.attachments || [],
                  requireAcknowledge: draft.requireAcknowledge || draft.priority === 'urgent',
                  pinned: draft.pinned,
                  postedByName: user?.name || 'System Administrator',
                  postedByRole: user?.role || '',
                  createdAt: new Date().toISOString(),
                }}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => { setComposerOpen(false); setEditingId(null); }}
              className="rounded-xl border border-ink-200 dark:border-[#1e3a73] px-4 py-2 text-xs font-bold text-ink-600 dark:text-slate-300 hover:bg-ink-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50 transition ${draft.category === 'question'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500'
                : 'bg-blue-600 hover:bg-blue-700'
                }`}
            >
              <Send size={14} />
              {saving
                ? 'Sending…'
                : editingId
                  ? 'Save Changes'
                  : draft.category === 'question'
                    ? 'Send Question'
                    : 'Publish Announcement'}
            </button>
          </div>
        </form>
      )}

      {/* ── Filter Tabs & Search ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-ink-100 dark:border-[#1b2f5e] bg-white dark:bg-[#08132e] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'all', label: 'All Active' },
            { key: 'weekly_digest', label: '📊 Weekly Digest' },
            { key: 'activity_reminder', label: '📡 Activity Reminders' },
            { key: 'appreciation', label: '🏆 Appreciations' },
            { key: 'question', label: '❓ Questions' },
            { key: 'urgent', label: '🔴 Urgent' },
            { key: 'medium', label: '🟡 Medium' },
            { key: 'normal', label: '🟢 Normal' },
            { key: 'mentioned', label: '@ Mentioned Me' },
            ...(canManage ? [{ key: 'archived', label: 'Archived' }] : []),
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setPriorityFilter(tab.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${priorityFilter === tab.key
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-ink-50 dark:bg-[#0d1c45] text-ink-600 dark:text-slate-300 hover:bg-ink-100'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements…"
            className="w-full sm:w-56 rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* ── Announcements Feed ── */}
      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-2xl border border-ink-100 dark:border-[#1b2f5e] bg-white dark:bg-[#08132e]" />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#08132e] py-12 text-center">
          <Megaphone size={28} className="mx-auto mb-2 text-ink-300" />
          <p className="text-sm font-bold text-ink-600 dark:text-slate-300">No announcements in this view</p>
          <p className="text-xs text-ink-400 mt-1">
            {canManage
              ? 'Click "Post Announcement" above to broadcast an update to all staff or specific employees.'
              : 'Any notices or mentions posted by System Administration will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {displayed.map((ann) => {
            const canEditThis =
              canManage ||
              (ann.category === 'question' &&
                ann.postedBy &&
                String(ann.postedBy?._id || ann.postedBy) === String(user?._id || ''));
            return (
              <AnnouncementCard
                key={ann._id}
                announcement={ann}
                currentUserId={user?._id}
                canManage={canManage}
                allowReply={true}
                defaultRepliesOpen={(ann.replies || []).length > 0 || highlightId === String(ann._id)}
                highlighted={highlightId === String(ann._id)}
                onAcknowledge={handleAcknowledge}
                acknowledgingId={acknowledgingId}
                onAnnouncementUpdated={(updated) => {
                  setAnnouncements((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
                }}
                onEdit={canEditThis ? handleEdit : undefined}
                onDelete={canEditThis ? handleDelete : undefined}
                onToggleActive={canManage ? handleToggleActive : undefined}
                onTogglePin={canManage ? handleTogglePin : undefined}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
