import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Navigation, ArrowRight, RefreshCw } from 'lucide-react';
import api from '../../api/axios';
import { detectAddisArea, formatDistanceLabel } from '../../utils/addisDistance';

export default function DashboardDeliveryDistancePanel() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadTakeawayOrders = useCallback(async () => {
    try {
      const now = new Date();
      const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const { data } = await api.get('/captain-orders', {
        params: { orderType: 'takeaway', date: todayLocal, limit: 30 },
      });
      const list = Array.isArray(data?.orders) ? data.orders : Array.isArray(data) ? data : [];
      setOrders(list.filter((o) => o.status !== 'voided' && o.status !== 'cancelled'));
    } catch (_) {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTakeawayOrders();
    const timer = setInterval(loadTakeawayOrders, 15000);
    let bc = null;
    try {
      bc = new BroadcastChannel('baba_roti_orders');
      bc.onmessage = () => loadTakeawayOrders();
    } catch (_) {}
    return () => {
      clearInterval(timer);
      if (bc) bc.close();
    };
  }, [loadTakeawayOrders]);

  if (loading || orders.length === 0) return null;

  const enriched = orders
    .map((o) => {
      const areaMatch =
        o.distanceKm === null || o.distanceKm === undefined
          ? detectAddisArea(o.deliveryLocation)
          : null;
      const km =
        o.distanceKm !== null && o.distanceKm !== undefined
          ? Number(o.distanceKm)
          : areaMatch?.distanceKm ?? null;
      const lat = o.deliveryCoords?.lat ?? areaMatch?.lat ?? null;
      const lng = o.deliveryCoords?.lng ?? areaMatch?.lng ?? null;
      return { ...o, resolvedKm: km, resolvedLat: lat, resolvedLng: lng };
    })
    .sort((a, b) => (a.resolvedKm ?? 9999) - (b.resolvedKm ?? 9999));

  return (
    <div className="rounded-2xl border border-purple-200 bg-white shadow-soft overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-gradient-to-r from-purple-50 via-white to-blue-50 border-b border-purple-100">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
            <Navigation size={17} />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-ink-900">
              Takeaway &amp; Delivery Customers by Distance (km)
            </h3>
            <p className="text-xs text-ink-500">
              Today&apos;s delivery/takeaway orders sorted by distance from Baba Roti Café
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadTakeawayOrders}
            className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-600 hover:bg-ink-50"
          >
            <RefreshCw size={12} /> Refresh
          </button>
          <Link
            to="/captain-order"
            className="inline-flex items-center gap-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white px-3 py-1.5 text-xs font-bold transition"
          >
            Open Dispatch <ArrowRight size={13} />
          </Link>
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {enriched.map((o) => {
          const distText = o.resolvedKm !== null ? formatDistanceLabel(o.resolvedKm) : 'Distance not detected';
          const isFar = o.resolvedKm !== null && o.resolvedKm >= 8;
          return (
            <div
              key={o._id}
              className="rounded-xl border border-ink-200/80 bg-ink-50/40 p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-purple-600 text-white font-mono text-[11px] font-black">
                      {o.deliveryTicketNo || 'TAKEAWAY'}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-ink-500">
                      #{o.orderNo}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-ink-900">{o.customerName || 'Customer'}</p>
                  {o.customerPhone && (
                    <a
                      href={`tel:${o.customerPhone}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline mt-0.5"
                    >
                      <Phone size={11} /> {o.customerPhone}
                    </a>
                  )}
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-extrabold border shrink-0 ${
                    o.resolvedKm === null
                      ? 'bg-slate-100 text-slate-600 border-slate-200'
                      : isFar
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  📏 {distText}
                </span>
              </div>

              <div className="rounded-lg bg-white border border-ink-100 px-3 py-2 text-xs text-ink-700 flex items-start justify-between gap-2">
                <div className="flex items-start gap-1.5">
                  <MapPin size={13} className="text-purple-600 shrink-0 mt-0.5" />
                  <span className="font-medium leading-snug">
                    {o.deliveryLocation || 'No address specified'}
                  </span>
                </div>
                {o.resolvedLat && o.resolvedLng && (
                  <a
                    href={`https://maps.google.com/?q=${o.resolvedLat},${o.resolvedLng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-blue-600 underline shrink-0"
                  >
                    Map
                  </a>
                )}
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-ink-100">
                <span className="font-bold text-emerald-700">
                  ETB {Number(o.grandTotal || 0).toFixed(2)}
                </span>
                <span className="uppercase text-[10px] font-extrabold tracking-wide px-2 py-0.5 rounded bg-ink-100 text-ink-700">
                  {(o.status || '').replace(/_/g, ' ')}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
