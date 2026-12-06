'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  LogOut,
  QrCode,
  RefreshCw,
  Undo2,
  Users,
  Volume2,
  Wallet,
} from 'lucide-react';
import type {
  OrderPaymentMode,
  OrderPaymentStatus,
  StaffOrderRow,
  TableOccupancyRow,
} from '@/lib/orders';
import { formatRupees } from '@/lib/pricing';

interface Props {
  surface: 'kitchen' | 'staff';
  initialAuthed: boolean;
  initialOrders: StaffOrderRow[];
  initialTables?: TableOccupancyRow[];
  cafeName: string;
}

export function StaffKdsClient({
  surface,
  initialAuthed,
  initialOrders,
  initialTables = [],
  cafeName,
}: Props) {
  const isKitchen = surface === 'kitchen';
  const [authed, setAuthed] = useState(initialAuthed);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [orders, setOrders] = useState<StaffOrderRow[]>(initialOrders);
  const [tables, setTables] = useState<TableOccupancyRow[]>(initialTables);
  const [sseConnected, setSseConnected] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [mobileTab, setMobileTab] = useState<'incoming' | 'preparing' | 'ready' | 'tables'>(
    isKitchen ? 'incoming' : 'tables'
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const knownOrderIdsRef = useRef<Set<string>>(new Set(initialOrders.map((o) => o.id)));
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playChime = useCallback(() => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      [660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.38);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.14);
        osc.stop(ctx.currentTime + idx * 0.14 + 0.4);
      });
      setAudioUnlocked(true);
    } catch {
      // Audio unavailable
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      if ('wakeLock' in navigator) {
        await navigator.wakeLock.request('screen');
        setWakeLockActive(true);
      }
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  const applySnapshot = useCallback(
    (nextOrders: StaffOrderRow[], nextTables: TableOccupancyRow[] | undefined, chimeOnNew: boolean) => {
      const filteredOrders = isKitchen
        ? nextOrders.filter((o) => o.order_status !== 'served')
        : nextOrders;
      const hasBrandNewIncoming = filteredOrders.some(
        (o) => o.order_status === 'incoming' && !knownOrderIdsRef.current.has(o.id)
      );
      knownOrderIdsRef.current = new Set(filteredOrders.map((o) => o.id));
      setOrders(filteredOrders);
      if (nextTables) setTables(nextTables);
      if (chimeOnNew && hasBrandNewIncoming) {
        playChime();
      }
    },
    [isKitchen, playChime]
  );

  const syncOrders = useCallback(
    async (chimeOnNew: boolean) => {
      try {
        const res = await fetch('/api/staff/orders', { cache: 'no-store' });
        if (res.status === 401) {
          setAuthed(false);
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          orders?: StaffOrderRow[];
          tables?: TableOccupancyRow[];
        };
        if (data.orders) {
          applySnapshot(data.orders, data.tables, chimeOnNew);
        }
      } catch {
        // transient error
      }
    },
    [applySnapshot]
  );

  useEffect(() => {
    if (!authed) return;

    const unlockOnGesture = () => {
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
        if (audioCtxRef.current.state === 'suspended') {
          void audioCtxRef.current.resume();
        }
        setAudioUnlocked(true);
      } catch {
        // ignore
      }
    };
    window.addEventListener('pointerdown', unlockOnGesture, { once: true });

    const es = new EventSource('/api/staff/events');
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);

    const handleEvent = (evt: MessageEvent, chimeOnNew: boolean) => {
      try {
        const data = JSON.parse(evt.data) as {
          orders?: StaffOrderRow[];
          tables?: TableOccupancyRow[];
        };
        if (!data.orders) return;
        applySnapshot(data.orders, data.tables, chimeOnNew);
        setSseConnected(true);
      } catch {
        // ignore malformed frame
      }
    };

    es.addEventListener('snapshot', (e) => handleEvent(e as MessageEvent, true));
    es.addEventListener('order_created', (e) => handleEvent(e as MessageEvent, true));
    es.addEventListener('order_updated', (e) => handleEvent(e as MessageEvent, false));

    const pollId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncOrders(true);
      }
    }, 3000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncOrders(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(pollId);
      es.close();
      setSseConnected(false);
    };
  }, [authed, applySnapshot, syncOrders]);

  async function handlePinLogin(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    playChime();
    void requestWakeLock();
    const res = await fetch('/api/auth/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPinError(data.error || 'Invalid PIN');
      return;
    }
    setAuthed(true);
    setPin('');
    await syncOrders(false);
  }

  async function updateOrder(
    orderId: string,
    patch: {
      orderStatus?: 'incoming' | 'preparing' | 'ready' | 'served';
      paymentStatus?: OrderPaymentStatus;
      paymentMode?: OrderPaymentMode;
      cardLast4?: string;
    }
  ) {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await syncOrders(false);
    }
  }

  async function completeTableSession(tableId: string) {
    const res = await fetch(`/api/staff/tables/${tableId}/close`, { method: 'POST' });
    if (res.ok) {
      await syncOrders(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/staff', { method: 'DELETE' });
    setAuthed(false);
    setOrders([]);
  }

  const grouped = useMemo(() => {
    return {
      incoming: orders.filter((o) => o.order_status === 'incoming'),
      preparing: orders.filter((o) => o.order_status === 'preparing'),
      ready: orders.filter((o) => o.order_status === 'ready'),
      unpaidServed: orders.filter(
        (o) => o.order_status === 'served' && o.payment_status !== 'verified_paid'
      ),
    };
  }, [orders]);

  function getElapsed(createdAt: string): { label: string; level: 'normal' | 'warn' | 'urgent' } {
    const diffSec = Math.max(0, Math.floor((nowMs - new Date(createdAt).getTime()) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    const label = `${mins}m ${String(secs).padStart(2, '0')}s`;
    if (mins >= 10) return { label, level: 'urgent' };
    if (mins >= 5) return { label, level: 'warn' };
    return { label, level: 'normal' };
  }

  function paymentBadgeMeta(order: StaffOrderRow) {
    if (order.payment_status === 'verified_paid') {
      return {
        tone: 'bg-[#DCFCE7] text-[#166534]',
        label: `Paid & Verified${order.card_last4 ? ` (•••• ${order.card_last4})` : ''} • ${formatRupees(order.subtotal_paise)}`,
      };
    }
    if (order.payment_mode === 'credit_card') {
      if (order.payment_status === 'card_processing') {
        return {
          tone: 'bg-[#DBEAFE] text-[#1E40AF]',
          label: `Card Swipe in Progress • ${formatRupees(order.subtotal_paise)}`,
        };
      }
      if (order.payment_status === 'card_failed') {
        return {
          tone: 'bg-[#FEE2E2] text-[#991B1B]',
          label: `Card Swipe Failed • ${formatRupees(order.subtotal_paise)}`,
        };
      }
      return {
        tone: 'bg-[#FEF3C7] text-[#92400E]',
        label: `Bring Card Machine • ${formatRupees(order.subtotal_paise)}`,
      };
    }
    if (order.payment_mode === 'upi_qr') {
      return {
        tone: 'bg-[#FEF3C7] text-[#92400E]',
        label: `UPI QR • Verify Soundbox • ${formatRupees(order.subtotal_paise)}`,
      };
    }
    return {
      tone: 'bg-[#FEE2E2] text-[#991B1B]',
      label: `Cash Due • ${formatRupees(order.subtotal_paise)}`,
    };
  }

  if (!authed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] p-4 text-[#1C1917]">
        <form
          onSubmit={handlePinLogin}
          className="w-full max-w-sm rounded-3xl border border-[#E7E0D6] bg-white p-7 shadow-lg"
        >
          <span className="font-script block text-2xl text-[#9A5B13]">Editorial Atelier</span>
          <h1 className="font-display mt-0.5 text-2xl font-semibold uppercase tracking-tight text-[#1C1917]">
            {cafeName} &bull; {isKitchen ? 'Kitchen Display' : 'Floor & Cashier Desk'}
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            {isKitchen
              ? 'Enter shift PIN to view incoming dishes & prep status'
              : 'Enter shift PIN to manage table occupancy, service & payments'}
          </p>

          <label htmlFor="staff-pin" className="mt-6 block text-xs font-semibold text-[#57534E]">
            Staff Shift PIN
          </label>
          <input
            id="staff-pin"
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
            className="num mt-2 min-h-[50px] w-full rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 text-center text-xl font-bold tracking-[0.25em] text-[#1C1917]"
            required
          />

          {pinError && (
            <p role="alert" className="mt-3 text-center text-xs font-bold text-[#DC2626]">
              {pinError}
            </p>
          )}

          <button
            type="submit"
            className="mt-6 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#1C1917] px-5 text-sm font-bold text-[#FAF7F2] hover:bg-[#9A5B13]"
          >
            Unlock &amp; Enable Audio Bell
          </button>

          <p className="mt-4 text-center text-xs text-[#57534E]">
            Demo PIN: <span className="num font-bold text-[#1C1917]">1234</span>
          </p>
        </form>
      </main>
    );
  }

  const occupiedCount = tables.filter((t) => Boolean(t.session_id)).length;

  const columns: Array<{
    key: 'incoming' | 'preparing' | 'ready';
    title: string;
    dotClass: string;
    items: StaffOrderRow[];
  }> = [
    { key: 'incoming', title: 'Incoming', dotClass: 'bg-[#D97706]', items: grouped.incoming },
    { key: 'preparing', title: 'Preparing', dotClass: 'bg-[#2563EB]', items: grouped.preparing },
    {
      key: 'ready',
      title: isKitchen ? 'Ready for Serve' : 'Ready / Pickup',
      dotClass: 'bg-[#16A34A]',
      items: grouped.ready,
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917]">
      {/* Unified Header */}
      <header className="sticky top-0 z-30 border-b border-[#E7E0D6] bg-white/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-script block text-lg text-[#9A5B13]">
              {isKitchen ? 'Kitchen Prep Screen (Items Only)' : 'Floor Operations & Payments'}
            </span>
            <h1 className="font-display text-2xl font-semibold uppercase tracking-tight text-[#1C1917]">
              {cafeName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 py-0.5 font-semibold text-[#1C1917]">
                <span className={`h-2 w-2 rounded-full ${sseConnected ? 'bg-[#16A34A]' : 'bg-[#D97706]'}`} />
                {sseConnected ? 'Live Connected' : 'Syncing...'}
              </span>
              <span className="num rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 py-0.5 font-semibold text-[#1C1917]">
                {orders.length} Active {orders.length === 1 ? 'Ticket' : 'Tickets'}
              </span>
              {!isKitchen && (
                <span className="num rounded-full border border-[#E7E0D6] bg-[#F7EFE2] px-2.5 py-0.5 font-semibold text-[#9A5B13]">
                  {occupiedCount}/{tables.length} Tables Occupied
                </span>
              )}
              {wakeLockActive && (
                <span className="rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 py-0.5 text-[#57534E]">
                  Screen Awake
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={isKitchen ? '/staff' : '/kitchen'}
              className="inline-flex min-h-[42px] items-center rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-4 text-xs font-bold text-[#1C1917] hover:border-[#9A5B13]"
            >
              {isKitchen ? 'Open Floor Desk (/staff)' : 'Open Kitchen View (/kitchen)'}
            </a>
            <button
              type="button"
              onClick={() => {
                playChime();
                void requestWakeLock();
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#9A5B13] bg-[#F7EFE2] px-4 text-xs font-bold text-[#9A5B13] hover:bg-[#EFE3CF]"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              {audioUnlocked ? 'Chime Active' : 'Enable Chime'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#E7E0D6] bg-white px-4 text-xs font-semibold text-[#1C1917] hover:bg-[#FAF7F2]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              End Shift
            </button>
          </div>
        </div>

        {/* Mobile Tab Switcher */}
        <div className={`mt-3 grid gap-2 md:hidden ${isKitchen ? 'grid-cols-3' : 'grid-cols-4'}`}>
          {!isKitchen && (
            <button
              type="button"
              onClick={() => setMobileTab('tables')}
              className={`min-h-[42px] rounded-full border px-2 text-xs font-bold ${
                mobileTab === 'tables'
                  ? 'border-[#9A5B13] bg-[#9A5B13] text-white'
                  : 'border-[#E7E0D6] bg-[#FAF7F2] text-[#1C1917]'
              }`}
            >
              Tables ({occupiedCount})
            </button>
          )}
          {columns.map((col) => (
            <button
              key={col.key}
              type="button"
              aria-pressed={mobileTab === col.key}
              onClick={() => setMobileTab(col.key)}
              className={`min-h-[42px] rounded-full border px-2 text-xs font-bold ${
                mobileTab === col.key
                  ? 'border-[#1C1917] bg-[#1C1917] text-[#FAF7F2]'
                  : 'border-[#E7E0D6] bg-[#FAF7F2] text-[#1C1917]'
              }`}
            >
              {col.key === 'ready' ? 'Ready' : col.title} ({col.items.length})
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
        {/* STAFF ONLY: LIVE TABLE OCCUPANCY MAP */}
        {!isKitchen && (
          <section
            className={`${mobileTab === 'tables' ? 'block' : 'hidden'} rounded-[22px] border border-[#E7E0D6] bg-white p-5 md:block`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#9A5B13]" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold uppercase">
                  Live Table Occupancy Map
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void syncOrders(false)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E7E0D6] px-3 text-xs font-semibold hover:bg-[#FAF7F2]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {tables.map((t) => {
                const isOccupied = Boolean(t.session_id);
                const dwellMins = t.opened_at
                  ? Math.max(1, Math.floor((nowMs - new Date(t.opened_at).getTime()) / 60_000))
                  : 0;
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl border p-3.5 ${
                      isOccupied
                        ? 'border-[#9A5B13] bg-[#F7EFE2]/60'
                        : 'border-[#E7E0D6] bg-[#FAF7F2]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="num text-sm font-bold text-[#1C1917]">{t.table_label}</strong>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isOccupied
                            ? 'bg-[#9A5B13] text-white'
                            : 'bg-[#DCFCE7] text-[#166534]'
                        }`}
                      >
                        {isOccupied ? `Occupied • ${dwellMins}m` : 'Empty'}
                      </span>
                    </div>

                    {isOccupied ? (
                      <>
                        <div className="num mt-2 text-xs text-[#57534E]">
                          {t.order_count} {t.order_count === 1 ? 'order' : 'orders'} &bull;{' '}
                          <strong className="text-[#1C1917]">{formatRupees(t.total_paise)}</strong>
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold">
                          {t.unpaid_count > 0 ? (
                            <span className="text-[#991B1B]">{t.unpaid_count} unpaid</span>
                          ) : (
                            <span className="text-[#166534]">All paid &#10003;</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void completeTableSession(t.id)}
                          className="mt-2.5 min-h-[36px] w-full rounded-xl bg-[#1C1917] px-3 text-xs font-bold text-white hover:bg-[#166534]"
                        >
                          Complete Session / Mark Empty
                        </button>
                      </>
                    ) : (
                      <p className="mt-2 text-xs text-[#57534E]">
                        Ready for guests to scan QR &amp; order.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* STAFF ONLY: SERVED BUT UNPAID BILLS */}
        {!isKitchen && grouped.unpaidServed.length > 0 && (
          <section className="rounded-[22px] border border-[#FCA5A5] bg-[#FEF2F2] p-4">
            <h2 className="font-display text-sm font-semibold uppercase text-[#991B1B]">
              Served — Payment Still Pending ({grouped.unpaidServed.length})
            </h2>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {grouped.unpaidServed.map((order) => {
                const badge = paymentBadgeMeta(order);
                return (
                  <div key={order.id} className="rounded-xl border border-[#E7E0D6] bg-white p-3 text-xs">
                    <div className="flex justify-between font-bold">
                      <span className="num">
                        {order.table_label} #{order.order_number}
                        {order.guest_name ? ` (${order.guest_name})` : ''}
                      </span>
                      <span className="num">{formatRupees(order.subtotal_paise)}</span>
                    </div>
                    <div className={`mt-1.5 rounded-lg px-2.5 py-1 font-semibold ${badge.tone}`}>
                      {badge.label}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {order.payment_mode === 'credit_card' && order.payment_status === 'card_requested' && (
                        <button
                          type="button"
                          onClick={() => updateOrder(order.id, { paymentStatus: 'card_processing' })}
                          className="rounded-lg bg-[#1D4ED8] px-2.5 py-1.5 font-bold text-white"
                        >
                          Swipe Sent
                        </button>
                      )}
                      {order.payment_mode === 'credit_card' && order.payment_status !== 'verified_paid' && (
                        <button
                          type="button"
                          onClick={() => updateOrder(order.id, { paymentStatus: 'card_failed' })}
                          className="rounded-lg border border-[#FCA5A5] px-2.5 py-1.5 font-bold text-[#991B1B]"
                        >
                          Card Failed
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => updateOrder(order.id, { paymentStatus: 'verified_paid' })}
                        className="rounded-lg bg-[#166534] px-3 py-1.5 font-bold text-white"
                      >
                        Mark Paid &#10003;
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ORDER LANES */}
        <div className="grid gap-5 md:grid-cols-3">
          {columns.map((col) => (
            <section
              key={col.key}
              className={`${mobileTab === col.key ? 'block' : 'hidden'} rounded-[22px] border border-[#E7E0D6] bg-[#F3EDE3]/60 p-3.5 md:block`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h2 className="flex items-center gap-2 text-xs font-bold text-[#57534E]">
                  <span className={`h-2.5 w-2.5 rounded-full ${col.dotClass}`} />
                  {col.title}
                </h2>
                <span className="num rounded-full border border-[#E7E0D6] bg-white px-2.5 py-0.5 text-xs font-bold text-[#1C1917]">
                  {col.items.length}
                </span>
              </div>

              {col.items.length === 0 && (
                <div className="rounded-2xl border border-dashed border-[#D6CCC0] bg-white/60 p-8 text-center text-xs text-[#57534E]">
                  No tickets in {col.title.toLowerCase()}
                </div>
              )}

              <div className="space-y-3.5">
                {col.items.map((order) => {
                  const elapsed = getElapsed(order.created_at);
                  const badge = paymentBadgeMeta(order);
                  const leftAccent =
                    order.order_status === 'incoming'
                      ? 'border-l-4 border-l-[#D97706]'
                      : order.order_status === 'preparing'
                        ? 'border-l-4 border-l-[#2563EB]'
                        : 'border-l-4 border-l-[#16A34A]';

                  return (
                    <article
                      key={order.id}
                      className={`overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white shadow-xs ${leftAccent}`}
                    >
                      {/* Ticket Header */}
                      <div className="flex items-center justify-between gap-2 border-b border-[#E7E0D6] bg-[#FAF7F2] px-4 py-3">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="num text-[17px] font-bold text-[#1C1917]">
                            {order.table_label}
                          </span>
                          <span className="num text-xs font-semibold text-[#57534E]">
                            #{order.order_number}
                          </span>
                          {!isKitchen && order.guest_name && (
                            <span className="text-xs font-medium text-[#9A5B13]">
                              &bull; {order.guest_name}
                            </span>
                          )}
                        </div>
                        <span
                          className={`num rounded-full px-2.5 py-1 text-xs font-bold ${
                            elapsed.level === 'urgent'
                              ? 'bg-[#FEE2E2] text-[#991B1B]'
                              : elapsed.level === 'warn'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'border border-[#E7E0D6] bg-white text-[#57534E]'
                          }`}
                        >
                          {elapsed.label}
                        </span>
                      </div>

                      {/* STAFF ONLY: Payment & Credit Card Lifecycle Strip */}
                      {!isKitchen && (
                        <div
                          className={`border-b border-[#E7E0D6] px-4 py-2.5 text-xs font-semibold ${badge.tone}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5">
                              {order.payment_status === 'verified_paid' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : order.payment_mode === 'credit_card' ? (
                                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : order.payment_mode === 'upi_qr' ? (
                                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {badge.label}
                            </span>

                            {order.payment_status !== 'verified_paid' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateOrder(order.id, { paymentStatus: 'verified_paid' })
                                }
                                className="min-h-[30px] rounded-lg border border-current/25 bg-white/90 px-2.5 text-[11px] font-bold hover:bg-white"
                              >
                                Mark Paid &#10003;
                              </button>
                            )}
                          </div>

                          {order.payment_mode === 'credit_card' &&
                            order.payment_status !== 'verified_paid' && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {order.payment_status === 'card_requested' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateOrder(order.id, { paymentStatus: 'card_processing' })
                                    }
                                    className="rounded-lg bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-bold text-white"
                                  >
                                    Send Machine to Table
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOrder(order.id, { paymentStatus: 'card_failed' })
                                  }
                                  className="rounded-lg border border-[#991B1B]/30 bg-white/80 px-2 py-1 text-[11px] font-bold text-[#991B1B]"
                                >
                                  Card Declined
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOrder(order.id, {
                                      paymentMode: 'cash',
                                      paymentStatus: 'pending_cash',
                                    })
                                  }
                                  className="rounded-lg border border-current/20 bg-white/80 px-2 py-1 text-[11px] font-bold"
                                >
                                  Switch to Cash
                                </button>
                              </div>
                            )}
                        </div>
                      )}

                      {/* Order Items (Visible on both Kitchen & Staff) */}
                      <div className="space-y-2.5 px-4 py-3.5">
                        {order.items_json.map((line, i) => (
                          <div
                            key={i}
                            className="flex items-baseline gap-2.5 text-[15px] font-semibold text-[#1C1917]"
                          >
                            <span className="num inline-flex h-[26px] min-w-[30px] items-center justify-center rounded-md border border-[#E7E0D6] bg-[#FAF7F2] px-1.5 text-xs font-bold text-[#9A5B13]">
                              {line.quantity}&times;
                            </span>
                            <span>{line.name}</span>
                          </div>
                        ))}
                        {order.customer_note && (
                          <div className="rounded-lg border-l-2 border-[#9A5B13] bg-[#F7EFE2] px-3 py-2 text-xs font-semibold text-[#1C1917]">
                            Guest note: {order.customer_note}
                          </div>
                        )}
                      </div>

                      {/* Role-Specific Footer Controls */}
                      <div className="flex gap-2 border-t border-[#E7E0D6] bg-[#FAF7F2]/60 px-4 py-3">
                        {isKitchen ? (
                          <>
                            {order.order_status === 'preparing' && (
                              <button
                                type="button"
                                onClick={() => updateOrder(order.id, { orderStatus: 'incoming' })}
                                className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs font-semibold text-[#57534E] hover:text-[#1C1917]"
                              >
                                <Undo2 className="h-4 w-4" aria-hidden="true" />
                                Undo
                              </button>
                            )}
                            {order.order_status === 'ready' && (
                              <button
                                type="button"
                                onClick={() => updateOrder(order.id, { orderStatus: 'preparing' })}
                                className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs font-semibold text-[#57534E] hover:text-[#1C1917]"
                              >
                                <Undo2 className="h-4 w-4" aria-hidden="true" />
                                Undo
                              </button>
                            )}

                            {order.order_status === 'incoming' && (
                              <button
                                type="button"
                                onClick={() => updateOrder(order.id, { orderStatus: 'preparing' })}
                                className="min-h-[46px] flex-1 rounded-xl bg-[#9A5B13] px-4 text-sm font-bold text-white hover:bg-[#78350F]"
                              >
                                Start Preparing &rarr;
                              </button>
                            )}
                            {order.order_status === 'preparing' && (
                              <button
                                type="button"
                                onClick={() => updateOrder(order.id, { orderStatus: 'ready' })}
                                className="min-h-[46px] flex-1 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white hover:bg-[#1E40AF]"
                              >
                                Mark Ready &rarr;
                              </button>
                            )}
                            {order.order_status === 'ready' && (
                              <div className="flex min-h-[46px] flex-1 items-center justify-center rounded-xl border border-[#86EFAC] bg-[#DCFCE7] px-3 text-xs font-bold text-[#166534]">
                                Ready for Serve &#10003;
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            {order.order_status === 'incoming' && (
                              <div className="flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3 text-xs font-bold text-[#92400E]">
                                Waiting for Kitchen
                              </div>
                            )}
                            {order.order_status === 'preparing' && (
                              <div className="flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-[#93C5FD] bg-[#EFF6FF] px-3 text-xs font-bold text-[#1E40AF]">
                                Kitchen Preparing
                              </div>
                            )}
                            {order.order_status === 'ready' && (
                              <button
                                type="button"
                                onClick={() => updateOrder(order.id, { orderStatus: 'served' })}
                                className="min-h-[46px] flex-1 rounded-xl bg-[#15803D] px-4 text-sm font-bold text-white hover:bg-[#166534]"
                              >
                                Mark Served &#10003;
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
