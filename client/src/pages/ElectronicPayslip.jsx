import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { CheckCircle2, Printer, ShieldCheck, AlertCircle, RefreshCw } from 'lucide-react';

const API_BASE = (() => {
  let base = import.meta.env.VITE_API_URL || '/api';
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1' && (base.includes('localhost') || base.includes(':5000'))) {
      base = '/api';
    }
  }
  return base;
})();

const ETB = (n) =>
  `${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ETB`;

export default function ElectronicPayslip() {
  const { id } = useParams();
  const [slip, setSlip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    axios
      .get(`${API_BASE}/hr/payslip/${id}`)
      .then((res) => {
        if (mounted) setSlip(res.data);
      })
      .catch((err) => {
        if (mounted) setError(err.response?.data?.message || 'Electronic payslip not found.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center gap-3 p-4">
        <RefreshCw size={28} className="animate-spin text-emerald-700" />
        <p className="text-sm font-semibold text-slate-600">Loading Electronic Payslip...</p>
      </div>
    );
  }

  if (error || !slip) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-red-200 p-6 max-w-md w-full text-center space-y-2 shadow-md">
          <AlertCircle size={36} className="mx-auto text-red-500" />
          <h2 className="text-lg font-bold text-slate-900">Payslip Unavailable</h2>
          <p className="text-sm text-slate-500">{error || 'Invalid or expired payslip link.'}</p>
        </div>
      </div>
    );
  }

  const gross = slip.baseSalary + slip.serviceChargeShare + slip.overtimePay + slip.bonus;
  const totalDed = slip.deductions + slip.advance;

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-100 via-amber-50/40 to-emerald-50/40 py-8 px-4 print:bg-white print:p-0">
      <div className="max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border border-amber-200/70 overflow-hidden print:shadow-none print:border-none print:rounded-none">
        {/* Luxury Baba Roti Header */}
        <div className="bg-gradient-to-r from-[#271406] via-[#3b1f0b] to-[#1f1005] text-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo.png"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              alt="Baba Roti Café"
              className="w-14 h-14 rounded-full object-cover border-2 border-amber-400/80 shadow-md bg-white"
            />
            <div>
              <h1 className="text-xl font-black tracking-tight text-amber-100">Baba Roti Café</h1>
              <p className="text-xs text-amber-300/90">Addis Ababa, Ethiopia &bull; HR &amp; Payroll</p>
            </div>
          </div>

          <div className="sm:text-right">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold uppercase tracking-wider">
              <ShieldCheck size={14} /> Verified Electronic Payslip
            </span>
            <p className="mt-1.5 font-mono text-sm font-bold text-amber-200">{slip.slipNo}</p>
          </div>
        </div>

        <div className="h-1.5 bg-gradient-to-r from-amber-400 via-emerald-500 to-amber-500" />

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Employee & Slip Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 rounded-2xl p-4 border border-slate-200/80 text-xs">
            <div className="space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Paid To (Employee)</p>
              <p className="text-base font-black text-slate-900">{slip.employeeName}</p>
              <p className="text-slate-600">
                Department: <strong className="text-slate-800">{slip.department}</strong>
              </p>
              <p className="text-slate-600">
                Position: <strong className="text-slate-800">{slip.position}</strong>
              </p>
            </div>
            <div className="sm:text-right space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Payslip Details</p>
              <p className="text-slate-600">
                Pay Month: <strong className="text-slate-900">{slip.month}</strong>
              </p>
              <p className="text-slate-600">
                Status:{' '}
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold uppercase text-[10px]">
                  <CheckCircle2 size={11} /> {slip.status}
                </span>
              </p>
              {slip.paidAt && (
                <p className="text-slate-600">
                  Paid On: <strong className="text-slate-800">{new Date(slip.paidAt).toLocaleDateString()}</strong>
                </p>
              )}
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-500 text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-4 text-left font-extrabold">Description</th>
                  <th className="py-2.5 px-4 text-right font-extrabold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-800">Base Salary</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-slate-900">{ETB(slip.baseSalary)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-emerald-700">Service Charge Share (+)</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">+{ETB(slip.serviceChargeShare)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-emerald-700">Overtime Pay (+)</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">+{ETB(slip.overtimePay)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-emerald-700">Bonus (+)</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">+{ETB(slip.bonus)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-rose-600">Deductions (-)</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-rose-600">-{ETB(slip.deductions)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-rose-600">Salary Advance (-)</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-rose-600">-{ETB(slip.advance)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
            <div className="text-xs text-slate-500 space-y-1">
              <p>Gross Earnings: <strong className="text-slate-800">{ETB(gross)}</strong></p>
              <p>Total Deductions: <strong className="text-rose-600">-{ETB(totalDed)}</strong></p>
            </div>
            <div className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-5 py-3.5 shadow-md text-right">
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-100 block">
                Net Salary Paid
              </span>
              <span className="text-2xl font-black">{ETB(slip.netPay)}</span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <p className="text-[11px] italic text-slate-400">
              Electronically verified by Baba Roti Café HR System.
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#271406] hover:bg-[#3b1f0b] text-amber-200 px-4 py-2 text-xs font-bold shadow-sm cursor-pointer"
            >
              <Printer size={14} /> Print / Save PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
