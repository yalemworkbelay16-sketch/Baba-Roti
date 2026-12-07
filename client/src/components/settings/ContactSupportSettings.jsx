import React, { useState, useEffect, useCallback } from 'react';
import {
  Headphones,
  RefreshCw,
  Phone,
  Mail,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Trash2,
  Search,
  Save,
} from 'lucide-react';
import api from '../../api/axios';
import Card from '../ui/Card';
import Button from '../ui/Button';

const STATUS_META = {
  open: {
    label: 'Open',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  in_progress: {
    label: 'In Progress',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  resolved: {
    label: 'Resolved',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export default function ContactSupportSettings({ onOpenCountChange }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [toast, setToast] = useState('');

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/support');
      const list = Array.isArray(data?.tickets) ? data.tickets : [];
      setTickets(list);
      const drafts = {};
      list.forEach((t) => {
        drafts[t._id] = t.adminReply || '';
      });
      setReplyDrafts(drafts);
      if (onOpenCountChange) {
        onOpenCountChange(data?.openCount ?? list.filter((t) => t.status === 'open').length);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [onOpenCountChange]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleUpdate = async (ticket, nextStatus) => {
    setSavingId(ticket._id);
    setError('');
    try {
      const { data } = await api.put(`/support/${ticket._id}`, {
        status: nextStatus || ticket.status,
        adminReply: replyDrafts[ticket._id] ?? ticket.adminReply ?? '',
      });
      const updated = data?.ticket || data;
      setTickets((prev) => {
        const next = prev.map((t) => (t._id === ticket._id ? updated : t));
        if (onOpenCountChange) {
          onOpenCountChange(next.filter((t) => t.status === 'open').length);
        }
        return next;
      });
      showToast('Support ticket updated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update support ticket.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (ticketId) => {
    if (!window.confirm('Delete this support ticket permanently?')) return;
    setDeletingId(ticketId);
    setError('');
    try {
      await api.delete(`/support/${ticketId}`);
      setTickets((prev) => {
        const next = prev.filter((t) => t._id !== ticketId);
        if (onOpenCountChange) {
          onOpenCountChange(next.filter((t) => t.status === 'open').length);
        }
        return next;
      });
      showToast('Support ticket deleted.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete support ticket.');
    } finally {
      setDeletingId(null);
    }
  };

  const openCount = tickets.filter((t) => t.status === 'open').length;
  const inProgressCount = tickets.filter((t) => t.status === 'in_progress').length;
  const resolvedCount = tickets.filter((t) => t.status === 'resolved').length;

  const filteredTickets = tickets.filter((t) => {
    if (filter !== 'all' && t.status !== filter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (t.name || '').toLowerCase().includes(q) ||
      (t.phone || '').toLowerCase().includes(q) ||
      (t.email || '').toLowerCase().includes(q) ||
      (t.question || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ink-100">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Headphones size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink-900">Contact Support Inbox</h2>
              <p className="text-sm text-ink-500">
                Questions and support requests submitted from the Login page Contact Support form.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={loadTickets}
            disabled={loading}
            className="self-start sm:self-auto"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </Button>
        </div>

        {/* Summary pills + search */}
        <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'all', label: `All (${tickets.length})` },
              { key: 'open', label: `Open (${openCount})` },
              { key: 'in_progress', label: `In Progress (${inProgressCount})` },
              { key: 'resolved', label: `Resolved (${resolvedCount})` },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  filter === item.key
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-ink-600 border-ink-200 hover:bg-ink-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email, question..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-ink-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>
        </div>

        {toast && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm text-emerald-700 font-medium">
            <CheckCircle2 size={16} />
            {toast}
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700 font-medium">
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {/* Tickets list */}
        <div className="mt-5 space-y-4">
          {loading ? (
            <div className="py-10 text-center text-sm text-ink-400">Loading support requests...</div>
          ) : filteredTickets.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-ink-200 rounded-xl bg-ink-50/40">
              <Headphones size={28} className="mx-auto text-ink-300 mb-2" />
              <p className="text-sm font-semibold text-ink-700">No support requests found</p>
              <p className="text-xs text-ink-400 mt-1">
                Submitted inquiries from the Login page will appear here.
              </p>
            </div>
          ) : (
            filteredTickets.map((ticket) => {
              const meta = STATUS_META[ticket.status] || STATUS_META.open;
              const isSaving = savingId === ticket._id;
              const isDeleting = deletingId === ticket._id;

              return (
                <div
                  key={ticket._id}
                  className="rounded-xl border border-ink-200 bg-white p-4 shadow-sm space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-ink-900">{ticket.name}</h3>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
                        <a
                          href={`tel:${ticket.phone}`}
                          className="inline-flex items-center gap-1 hover:text-blue-600 font-medium"
                        >
                          <Phone size={12} /> {ticket.phone}
                        </a>
                        <a
                          href={`mailto:${ticket.email}`}
                          className="inline-flex items-center gap-1 hover:text-blue-600 font-medium"
                        >
                          <Mail size={12} /> {ticket.email}
                        </a>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} />{' '}
                          {ticket.createdAt ? new Date(ticket.createdAt).toLocaleString() : 'Just now'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(ticket._id)}
                      disabled={isDeleting}
                      className="self-start inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition"
                    >
                      <Trash2 size={13} />
                      {isDeleting ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>

                  <div className="rounded-lg bg-ink-50 border border-ink-100 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-ink-400 mb-1">
                      <MessageSquare size={12} /> Question / Issue
                    </div>
                    <p className="text-sm text-ink-800 whitespace-pre-wrap leading-relaxed">
                      {ticket.question}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-ink-600">
                      Admin / Tech Notes &amp; Reply
                    </label>
                    <textarea
                      rows={2}
                      value={replyDrafts[ticket._id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [ticket._id]: e.target.value }))
                      }
                      placeholder="Write internal resolution notes or reply sent to user..."
                      className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-ink-400">
                        {ticket.status === 'resolved' && ticket.resolvedByName && (
                          <span>
                            Resolved by <strong className="text-ink-600">{ticket.resolvedByName}</strong>
                            {ticket.resolvedAt
                              ? ` on ${new Date(ticket.resolvedAt).toLocaleString()}`
                              : ''}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isSaving}
                          onClick={() => handleUpdate(ticket, ticket.status)}
                        >
                          <Save size={13} />
                          Save Note
                        </Button>
                        {ticket.status !== 'in_progress' && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleUpdate(ticket, 'in_progress')}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition"
                          >
                            Mark In Progress
                          </button>
                        )}
                        {ticket.status !== 'resolved' ? (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleUpdate(ticket, 'resolved')}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition"
                          >
                            Mark Resolved
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleUpdate(ticket, 'open')}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition"
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>
    </div>
  );
}
