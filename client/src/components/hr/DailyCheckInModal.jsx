import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle2, X, LogOut } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';

export default function DailyCheckInModal() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const [working, setWorking] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    const todayKey = new Date().toISOString().slice(0, 10);
    const dismissedKey = `hr_checkin_dismissed_${user._id}_${todayKey}`;
    if (sessionStorage.getItem(dismissedKey)) return;

    api
      .get('/hr/my-status')
      .then((res) => {
        const d = res.data;
        setStatus(d);
        if (d?.employee && !d?.checkedIn) {
          setOpen(true);
        }
      })
      .catch(() => {});
  }, [user]);

  const handleDismiss = () => {
    if (user) {
      const todayKey = new Date().toISOString().slice(0, 10);
      sessionStorage.setItem(`hr_checkin_dismissed_${user._id}_${todayKey}`, '1');
    }
    setOpen(false);
  };

  const handleCheckIn = async () => {
    setWorking(true);
    try {
      const { data } = await api.post('/hr/self-checkin', { shift: 'Full Day' });
      setDoneMsg(`Checked in at ${data?.attendance?.checkIn || 'now'}!`);
      setTimeout(() => setOpen(false), 1400);
    } catch (_) {
      setOpen(false);
    } finally {
      setWorking(false);
    }
  };

  if (!open || !status?.employee) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-blue-100 text-center space-y-4 relative">
        <button
          type="button"
          onClick={handleDismiss}
          className="absolute top-3 right-3 text-ink-400 hover:text-ink-700 p-1"
          aria-label="Close"
        >
          <X size={16} />
        </button>

        <div className="mx-auto h-14 w-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
          <Clock size={28} />
        </div>

        <div>
          <h3 className="text-lg font-black text-ink-900">Good Morning, {status.employee.firstName}!</h3>
          <p className="text-xs text-ink-500 mt-1">
            Please record your daily attendance check-in before starting work.
          </p>
        </div>

        {status.leaveBalance && (
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-ink-50 p-2.5 text-[11px]">
            <div>
              <span className="text-ink-400 block">Annual</span>
              <strong className="text-emerald-700">{status.leaveBalance.annual.remaining}d left</strong>
            </div>
            <div>
              <span className="text-ink-400 block">Sick</span>
              <strong className="text-blue-700">{status.leaveBalance.sick.remaining}d left</strong>
            </div>
            <div>
              <span className="text-ink-400 block">Emergency</span>
              <strong className="text-amber-700">{status.leaveBalance.emergency.remaining}d left</strong>
            </div>
          </div>
        )}

        {doneMsg ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 py-2.5 text-sm font-bold text-emerald-700 flex items-center justify-center gap-1.5">
            <CheckCircle2 size={16} /> {doneMsg}
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDismiss}
              className="flex-1 py-2.5 rounded-xl border border-ink-200 text-xs font-bold text-ink-600 hover:bg-ink-50 cursor-pointer"
            >
              Later
            </button>
            <button
              type="button"
              disabled={working}
              onClick={handleCheckIn}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 size={14} /> {working ? 'Checking in...' : 'Check In Now'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
