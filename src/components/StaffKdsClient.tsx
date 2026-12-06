'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  QrCode,
  Undo2,
  Volume2,
  Wallet,
} from 'lucide-react';
import type { StaffOrderRow } from '@/lib/orders';
import { formatRupees } from '@/lib/pricing';

interface Props {
  initialAuthed: boolean;
  initialOrders: StaffOrderRow[];
  cafeName: string;
}

export function StaffKdsClient({ initialAuthed, initialOrders, cafeName }: Props) {
  const [authed, setAuthed] = useState(initialAuthed);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [orders, setOrders] = useState<StaffOrderRow[]>(initialOrders);
  const [sseConnected, setSseConnected] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [mobileTab, setMobileTab] = useState<'incoming' | 'preparing' | 'ready'>('incoming');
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

  const applyOrdersSnapshot = useCallback(
    (nextOrders: StaffOrderRow[], chimeOnNew: boolean) => {
      const hasBrandNewIncoming = nextOrders.some(
        (o) => o.order_status === 'incoming' && !knownOrderIdsRef.current.has(o.id)
      );
      knownOrderIdsRef.current = new Set(nextOrders.map((o) => o.id));
      setOrders(nextOrders);
      if (chimeOnNew && hasBrandNewIncoming) {
        playChime();
      }
    },
    [playChime]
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
        const data = (await res.json()) as { orders?: StaffOrderRow[] };
        if (data.orders) {
          applyOrdersSnapshot(data.orders, chimeOnNew);
        }
      } catch {
        // transient network hiccup; next SSE or poll retries
      }
    },
    [applyOrdersSnapshot]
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

    const handleOrders = (evt: MessageEvent, chimeOnNew: boolean) => {
      try {
        const data = JSON.parse(evt.data) as { orders?: StaffOrderRow[] };
        if (!data.orders) return;
        applyOrdersSnapshot(data.orders, chimeOnNew);
        setSseConnected(true);
      } catch {
        // ignore malformed frame
      }
    };

    es.addEventListener('snapshot', (e) => handleOrders(e as MessageEvent, true));
    es.addEventListener('order_created', (e) => handleOrders(e as MessageEvent, true));
    es.addEventListener('order_updated', (e) => handleOrders(e as MessageEvent, false));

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
  }, [authed, applyOrdersSnapshot, syncOrders]);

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
    const ordRes = await fetch('/api/staff/orders', { cache: 'no-store' });
    if (ordRes.ok) {
      const ordData = (await ordRes.json()) as { orders: StaffOrderRow[] };
      knownOrderIdsRef.current = new Set(ordData.orders.map((o) => o.id));
      setOrders(ordData.orders);
    }
  }

  async function updateOrder(
    orderId: string,
    patch: {
      orderStatus?: 'incoming' | 'preparing' | 'ready' | 'served';
      paymentStatus?: 'pending_verify' | 'pending_counter' | 'verified_paid';
    }
  ) {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setOrders((prev) =>
        prev
          .map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  order_status: patch.orderStatus ?? o.order_status,
                  payment_status: patch.paymentStatus ?? o.payment_status,
                }
              : o
          )
          .filter((o) => o.order_status !== 'served')
      );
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

  if (!authed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] p-4 text-[#1C1917]">
        <form
          onSubmit={handlePinLogin}
          className="w-full max-w-sm rounded-3xl border border-[#E7E0D6] bg-white p-7 shadow-lg"
        >
          <span className="font-script block text-2xl text-[#9A5B13]">Editorial Atelier</span>
          <h1 className="font-display mt-0.5 text-2xl font-semibold uppercase tracking-tight text-[#1C1917]">
            {cafeName} &bull; Kitchen Pass
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">Enter your shift PIN to open live order tickets</p>

          <label htmlFor="staff-pin" className="mt-6 block text-xs font-semibold text-[#57534E]">
            Staff Shift PIN
          </label>
          <input
            id="staff-pin"
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={8}
            required
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
            className="num mt-2 min-h-[50px] w-full rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 text-center text-xl font-bold tracking-[0.25em] text-[#1C1917]"
          />

          {pinError && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#991B1B]"
            >
              {pinError}
            </div>
          )}

          <button
            type="submit"
            className="mt-6 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#1C1917] px-5 text-sm font-bold text-[#FAF7F2] hover:bg-[#9A5B13]"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            Start Shift &amp; Enable Sound
          </button>
          <p className="mt-3 text-center text-xs text-[#57534E]">
            Demo PIN: <span className="num font-semibold text-[#1C1917]">1234</span>
          </p>
        </form>
      </main>
    );
  }

  const columns: Array<{
    key: 'incoming' | 'preparing' | 'ready';
    title: string;
    dotClass: string;
    items: StaffOrderRow[];
  }> = [
    { key: 'incoming', title: 'Incoming', dotClass: 'bg-[#D97706]', items: grouped.incoming },
    { key: 'preparing', title: 'On the Pass', dotClass: 'bg-[#2563EB]', items: grouped.preparing },
    { key: 'ready', title: 'Ready to Serve', dotClass: 'bg-[#16A34A]', items: grouped.ready },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917]">
      {/* Unified Editorial Atelier Header */}
      <header className="sticky top-0 z-30 border-b border-[#E7E0D6] bg-white/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-script block text-lg text-[#9A5B13]">Live Kitchen Pass</span>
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
              {wakeLockActive && (
                <span className="rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 py-0.5 text-[#57534E]">
                  Screen Awake
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playChime();
                void requestWakeLock();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#9A5B13] bg-[#F7EFE2] px-4 text-xs font-bold text-[#9A5B13] hover:bg-[#EFE3CF]"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              {audioUnlocked ? 'Chime Active' : 'Enable Chime'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E7E0D6] bg-white px-4 text-xs font-semibold text-[#1C1917] hover:bg-[#FAF7F2]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              End Shift
            </button>
          </div>
        </div>

        {/* Mobile Lane Switcher */}
        <div className="mt-3 grid grid-cols-3 gap-2 md:hidden">
          {columns.map((col) => (
            <button
              key={col.key}
              type="button"
              aria-pressed={mobileTab === col.key}
              onClick={() => setMobileTab(col.key)}
              className={`min-h-[44px] rounded-full border px-2 text-xs font-bold ${
                mobileTab === col.key
                  ? 'border-[#1C1917] bg-[#1C1917] text-[#FAF7F2]'
                  : 'border-[#E7E0D6] bg-[#FAF7F2] text-[#1C1917]'
              }`}
            >
              {col.title} ({col.items.length})
            </button>
          ))}
        </div>
      </header>

      {/* Editorial Printed-Pass Lanes */}
      <main className="mx-auto max-w-7xl p-4 sm:p-6">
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
                      {/* Top Ticket Header */}
                      <div className="flex items-center justify-between gap-2 border-b border-[#E7E0D6] bg-[#FAF7F2] px-4 py-3">
                        <div className="flex items-baseline gap-2">
                          <span className="num text-[17px] font-bold text-[#1C1917]">
                            {order.table_label}
                          </span>
                          <span className="num text-xs font-semibold text-[#57534E]">
                            #{order.order_number}
                          </span>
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

                      {/* Payment Verification Strip */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E0D6] px-4 py-2 text-xs font-semibold ${
                          order.payment_status === 'verified_paid'
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : order.payment_mode === 'upi_qr'
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : 'bg-[#FEE2E2] text-[#991B1B]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {order.payment_status === 'verified_paid' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : order.payment_mode === 'upi_qr' ? (
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {order.payment_status === 'verified_paid'
                            ? `Paid & Verified • ${formatRupees(order.subtotal_paise)}`
                            : order.payment_mode === 'upi_qr'
                              ? `UPI • Check Soundbox • ${formatRupees(order.subtotal_paise)}`
                              : `Pay at Counter • ${formatRupees(order.subtotal_paise)}`}
                        </span>

                        {order.payment_status !== 'verified_paid' && (
                          <button
                            type="button"
                            onClick={() => updateOrder(order.id, { paymentStatus: 'verified_paid' })}
                            className="min-h-[32px] rounded-lg border border-current/25 bg-white/80 px-2.5 text-[11px] font-bold hover:bg-white"
                          >
                            {order.payment_mode === 'upi_qr' ? 'Mark Paid' : 'Mark Settled'}
                          </button>
                        )}
                      </div>

                      {/* Order Items */}
                      <div className="space-y-2.5 px-4 py-3.5">
                        {order.items_json.map((line, i) => (
                          <div key={i} className="flex items-baseline gap-2.5 text-[15px] font-semibold text-[#1C1917]">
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

                      {/* Tactile Footer Controls */}
                      <div className="flex gap-2 border-t border-[#E7E0D6] bg-[#FAF7F2]/60 px-4 py-3">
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
                          <button
                            type="button"
                            onClick={() => updateOrder(order.id, { orderStatus: 'served' })}
                            className="min-h-[46px] flex-1 rounded-xl bg-[#15803D] px-4 text-sm font-bold text-white hover:bg-[#166534]"
                          >
                            Complete &amp; Serve &#10003;
                          </button>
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
