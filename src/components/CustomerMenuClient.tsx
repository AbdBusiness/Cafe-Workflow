'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  ExternalLink,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { MenuItemRow, TenantProfile } from '@/lib/tenant';
import { formatRupees } from '@/lib/pricing';
import { getDishImage } from '@/lib/dishImages';
import { FssaiMark } from './FssaiMark';

interface Props {
  tenant: TenantProfile;
  menu: MenuItemRow[];
  tableLabel: string | null;
  tableToken: string | null;
}

interface PlacedOrderState {
  id: string;
  orderNumber: number;
  subtotalPaise: number;
  orderStatus: string;
  paymentMode: string;
  paymentStatus: string;
  upiUri: string | null;
  upiQrDataUrl: string | null;
}

export function CustomerMenuClient({ tenant, menu, tableLabel, tableToken }: Props) {
  const isTableMode = Boolean(tableLabel && tableToken);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non_veg' | 'egg'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerNote, setCustomerNote] = useState('');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<PlacedOrderState | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  const categories = useMemo(() => {
    const unique = Array.from(new Set(menu.map((m) => m.category)));
    return ['All', ...unique];
  }, [menu]);

  const signatureItems = useMemo(() => {
    return menu.filter((m) => m.is_available).slice(0, 4);
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return menu.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (dietFilter !== 'all' && item.dietary_flag !== dietFilter) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menu, selectedCategory, dietFilter, searchTerm]);

  const cartSummary = useMemo(() => {
    let count = 0;
    let totalPaise = 0;
    const lines: Array<{ item: MenuItemRow; qty: number }> = [];
    for (const item of menu) {
      const qty = cart[item.id] ?? 0;
      if (qty > 0) {
        count += qty;
        totalPaise += item.price_paise * qty;
        lines.push({ item, qty });
      }
    }
    return { count, totalPaise, lines };
  }, [cart, menu]);

  useEffect(() => {
    if (!activeOrder || !tableToken) return;
    const es = new EventSource(
      `/api/orders/${encodeURIComponent(activeOrder.id)}/events?tableToken=${encodeURIComponent(tableToken)}`
    );

    const handlePayload = (evt: MessageEvent) => {
      try {
        const parsed = JSON.parse(evt.data) as {
          order?: { order_status: string; payment_status: string };
        };
        if (parsed.order) {
          setActiveOrder((prev) =>
            prev
              ? {
                  ...prev,
                  orderStatus: parsed.order!.order_status,
                  paymentStatus: parsed.order!.payment_status,
                }
              : null
          );
        }
      } catch {
        // ignore parse errors
      }
    };

    es.addEventListener('snapshot', handlePayload);
    es.addEventListener('order_updated', handlePayload);

    const pollId = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(activeOrder.id)}?tableToken=${encodeURIComponent(tableToken)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const parsed = (await res.json()) as {
          order?: { order_status: string; payment_status: string };
        };
        if (parsed.order) {
          setActiveOrder((prev) =>
            prev
              ? {
                  ...prev,
                  orderStatus: parsed.order!.order_status,
                  paymentStatus: parsed.order!.payment_status,
                }
              : null
          );
        }
      } catch {
        // ignore transient network error
      }
    }, 4000);

    return () => {
      clearInterval(pollId);
      es.close();
    };
  }, [activeOrder?.id, tableToken]);

  function adjustQty(itemId: string, delta: number) {
    setCart((prev) => {
      const nextQty = Math.max(0, Math.min(20, (prev[itemId] ?? 0) + delta));
      const copy = { ...prev };
      if (nextQty === 0) delete copy[itemId];
      else copy[itemId] = nextQty;
      return copy;
    });
  }

  async function submitOrder(paymentMode: 'upi_qr' | 'pay_at_counter') {
    if (!tableToken || cartSummary.count === 0 || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableToken,
          paymentMode,
          customerNote,
          idempotencyKey,
          items: cartSummary.lines.map((l) => ({
            menuItemId: l.item.id,
            quantity: l.qty,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not place order. Please try again.');
        return;
      }
      setActiveOrder({
        id: data.order.id,
        orderNumber: data.order.order_number,
        subtotalPaise: data.order.subtotal_paise,
        orderStatus: data.order.order_status,
        paymentMode,
        paymentStatus: data.order.payment_status,
        upiUri: data.upiUri,
        upiQrDataUrl: data.upiQrDataUrl,
      });
      setCart({});
      setCustomerNote('');
      setIsCheckoutOpen(false);
      setIdempotencyKey(crypto.randomUUID());
    } catch {
      setErrorMsg('Network error while sending order. Please check your connection.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const websiteHref = tenant.external_website_url || '/';

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-28 text-[#1C1917]">
      {/* Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-[#E7E0D6] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            {tenant.logo_url && (
              <img
                src={tenant.logo_url}
                alt={`${tenant.name} logo`}
                className="h-10 w-10 rounded-full border border-[#E7E0D6] object-cover"
              />
            )}
            <div>
              <h1 className="font-display text-xl font-semibold tracking-tight text-[#1C1917]">
                {tenant.name}
              </h1>
              <div className="flex items-center gap-2 text-xs text-[#57534E]">
                <span>{tenant.address.split(',')[0]}</span>
                <span>&bull;</span>
                <a
                  href={websiteHref}
                  className="inline-flex items-center gap-1 font-semibold text-[#9A5B13] hover:underline"
                >
                  Cafe Website <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          {isTableMode ? (
            <span className="num rounded-full bg-[#1C1917] px-3.5 py-1.5 text-xs font-semibold text-[#FAF7F2]">
              {tableLabel}
            </span>
          ) : (
            <span className="rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-semibold text-[#57534E]">
              Browse Only
            </span>
          )}
        </div>

        {!isTableMode && (
          <div className="border-t border-[#E7E0D6] bg-[#F7EFE2] px-4 py-2 text-center text-xs font-medium text-[#1C1917]">
            Browsing menu only. Dining in? Scan the QR standee on your table to place an order.
          </div>
        )}
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-5">
        {/* Live Order Tracker Card */}
        {activeOrder && (
          <section
            aria-live="polite"
            className="mb-6 rounded-[22px] border border-[#22C55E] bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#166534]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Order #{activeOrder.orderNumber} Sent to Kitchen
                </div>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  {tableLabel} &bull; Total{' '}
                  <span className="num font-bold text-[#1C1917]">
                    {formatRupees(activeOrder.subtotalPaise)}
                  </span>
                </p>
              </div>
              <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold capitalize text-[#166534]">
                {activeOrder.orderStatus}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-1.5 text-center text-xs font-semibold">
              {(['incoming', 'preparing', 'ready', 'served'] as const).map((step, idx) => {
                const steps = ['incoming', 'preparing', 'ready', 'served'];
                const activeIdx = steps.indexOf(activeOrder.orderStatus);
                const reached = idx <= activeIdx;
                return (
                  <div
                    key={step}
                    className={`rounded-xl px-2 py-2 capitalize ${
                      reached ? 'bg-[#1C1917] text-[#FAF7F2]' : 'bg-[#F3EDE3] text-[#57534E]'
                    }`}
                  >
                    {step}
                  </div>
                );
              })}
            </div>

            {activeOrder.paymentMode === 'upi_qr' && (
              <div className="mt-4 rounded-2xl border border-dashed border-[#9A5B13] bg-[#FAF7F2] p-4 text-center">
                <p className="text-xs font-semibold text-[#1C1917]">
                  {activeOrder.paymentStatus === 'verified_paid'
                    ? 'Payment verified by cafe counter'
                    : 'Scan or tap below to pay via UPI (Counter verifies on Soundbox)'}
                </p>
                {activeOrder.upiQrDataUrl && activeOrder.paymentStatus !== 'verified_paid' && (
                  <img
                    src={activeOrder.upiQrDataUrl}
                    alt={`UPI QR to pay ${formatRupees(activeOrder.subtotalPaise)}`}
                    className="mx-auto my-3 h-40 w-40 rounded-xl border border-[#E7E0D6] bg-white p-1.5"
                  />
                )}
                {activeOrder.upiUri && activeOrder.paymentStatus !== 'verified_paid' && (
                  <a
                    href={activeOrder.upiUri}
                    className="mt-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#1C1917] px-5 py-2 text-sm font-semibold text-[#FAF7F2]"
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    Open GPay / PhonePe / Paytm
                  </a>
                )}
              </div>
            )}

            {activeOrder.paymentMode === 'pay_at_counter' && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#F7EFE2] px-3.5 py-2.5 text-xs font-semibold text-[#1C1917]">
                <Wallet className="h-4 w-4 shrink-0 text-[#9A5B13]" aria-hidden="true" />
                Pay at Counter selected — settle your bill at the counter when done.
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveOrder(null)}
              className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#1C1917] bg-white px-4 text-sm font-bold text-[#1C1917] hover:bg-[#F3EDE3]"
            >
              <Sparkles className="h-4 w-4 text-[#9A5B13]" aria-hidden="true" />
              Order More Items (Round 2)
            </button>
          </section>
        )}

        {/* Chef's Signatures Horizontal Spotlight */}
        {!searchTerm && selectedCategory === 'All' && signatureItems.length > 0 && (
          <section className="mb-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-semibold uppercase tracking-tight text-[#1C1917]">
                Chef&rsquo;s Signatures
              </h2>
              <span className="font-script text-2xl text-[#9A5B13]">Crafted fresh today</span>
            </div>
            <div className="no-scrollbar -mx-4 mt-2.5 flex gap-3 overflow-x-auto px-4 pb-1">
              {signatureItems.map((item) => (
                <div
                  key={item.id}
                  className="w-40 shrink-0 overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white shadow-sm"
                >
                  <img
                    src={item.image_url || getDishImage(item.category, item.name)}
                    alt={item.name}
                    className="h-24 w-full object-cover"
                    loading="lazy"
                  />
                  <div className="p-2.5">
                    <div className="truncate text-xs font-semibold text-[#1C1917]">{item.name}</div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="num text-xs font-bold text-[#9A5B13]">
                        {formatRupees(item.price_paise)}
                      </span>
                      {isTableMode && (
                        <button
                          type="button"
                          onClick={() => adjustQty(item.id, 1)}
                          className="min-h-[30px] rounded-full border border-[#1C1917] px-2.5 text-[11px] font-bold text-[#1C1917] hover:bg-[#1C1917] hover:text-white"
                        >
                          {(cart[item.id] ?? 0) > 0 ? `${cart[item.id]} in bag` : '+ Add'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Search & Dietary Filters */}
        <div className="mb-3 flex flex-col gap-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search coffee, sourdough, woodfire..."
              aria-label="Search menu items"
              className="min-h-[46px] w-full rounded-2xl border border-[#E7E0D6] bg-white pl-10 pr-4 text-base text-[#1C1917] placeholder:text-[#78716C]"
            />
          </div>

          <div className="flex flex-wrap gap-2" aria-label="Dietary Filters">
            {(
              [
                ['all', 'All'],
                ['veg', 'Pure Veg'],
                ['egg', 'Egg'],
                ['non_veg', 'Non-Veg'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={dietFilter === key}
                onClick={() => setDietFilter(key)}
                className={`min-h-[42px] rounded-full border px-4 text-xs font-semibold transition ${
                  dietFilter === key
                    ? 'border-[#1C1917] bg-[#1C1917] text-[#FAF7F2]'
                    : 'border-[#E7E0D6] bg-white text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Category Chips */}
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 py-1" aria-label="Categories">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[42px] shrink-0 rounded-full border px-4 text-sm font-semibold transition ${
                selectedCategory === cat
                  ? 'border-[#9A5B13] bg-[#9A5B13] text-white'
                  : 'border-[#E7E0D6] bg-white text-[#1C1917]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Editorial Menu Dish Cards with Thumbnails */}
        <div className="flex flex-col gap-3.5">
          {filteredMenu.length === 0 && (
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-6 text-center text-sm text-[#57534E]">
              No matching dishes found. Try clearing your filter.
            </div>
          )}

          {filteredMenu.map((item) => {
            const itemQty = cart[item.id] ?? 0;
            const imgSrc = item.image_url || getDishImage(item.category, item.name);
            return (
              <article
                key={item.id}
                className={`flex items-center justify-between gap-4 rounded-[20px] border p-4 ${
                  item.is_available
                    ? 'border-[#E7E0D6] bg-white'
                    : 'border-[#E7E0D6] bg-[#F5F2EC]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <FssaiMark flag={item.dietary_flag} />
                  <h3 className="mt-1 text-[15px] font-bold text-[#1C1917]">{item.name}</h3>
                  {item.description && (
                    <p className="mt-0.5 text-xs text-[#57534E]">{item.description}</p>
                  )}
                  <div className="num mt-2.5 text-[15px] font-bold text-[#1C1917]">
                    {formatRupees(item.price_paise)}
                  </div>
                </div>

                {/* Dish Photo + Overlapping Control Pill */}
                <div className="relative shrink-0 pb-3">
                  <img
                    src={imgSrc}
                    alt={item.name}
                    loading="lazy"
                    className={`h-[88px] w-[88px] rounded-2xl border border-[#E7E0D6] object-cover ${
                      !item.is_available ? 'grayscale opacity-60' : ''
                    }`}
                  />

                  {!item.is_available ? (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#FCA5A5] bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-bold text-[#991B1B]">
                      Sold Out
                    </span>
                  ) : !isTableMode ? null : itemQty === 0 ? (
                    <button
                      type="button"
                      onClick={() => adjustQty(item.id, 1)}
                      className="absolute -bottom-1 left-1/2 min-h-[38px] min-w-[74px] -translate-x-1/2 rounded-full border border-[#1C1917] bg-white px-3 text-xs font-bold text-[#1C1917] shadow-md hover:bg-[#1C1917] hover:text-white"
                    >
                      + Add
                    </button>
                  ) : (
                    <div
                      className="absolute -bottom-1 left-1/2 inline-flex -translate-x-1/2 items-center rounded-full bg-[#1C1917] p-0.5 text-white shadow-md"
                      aria-label={`Quantity for ${item.name}`}
                    >
                      <button
                        type="button"
                        aria-label={`Decrease ${item.name}`}
                        onClick={() => adjustQty(item.id, -1)}
                        className="min-h-[36px] min-w-[32px] rounded-full text-sm font-bold hover:bg-white/15"
                      >
                        &minus;
                      </button>
                      <span className="num min-w-[20px] text-center text-xs font-bold">{itemQty}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.name}`}
                        onClick={() => adjustQty(item.id, 1)}
                        className="min-h-[36px] min-w-[32px] rounded-full text-sm font-bold hover:bg-white/15"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {/* Obsidian Sticky Cart Dock */}
      {isTableMode && cartSummary.count > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#332E29] bg-[#1C1917] text-[#FAF7F2] shadow-2xl">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
            <span role="status" aria-atomic="true" className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 text-[#FDE68A]" aria-hidden="true" />
              {cartSummary.count} {cartSummary.count === 1 ? 'item' : 'items'} &bull;{' '}
              <span className="num font-bold">{formatRupees(cartSummary.totalPaise)}</span>
            </span>
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className="min-h-[44px] rounded-full bg-[#9A5B13] px-5 text-sm font-bold text-white hover:bg-[#B45309]"
            >
              Review Order &rarr;
            </button>
          </div>
        </div>
      )}

      {/* Settle & Send Checkout Sheet */}
      {isCheckoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-title"
        >
          <div className="w-full max-w-lg rounded-t-3xl bg-[#FAF7F2] p-5 text-[#1C1917] shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-[#E7E0D6] pb-3">
              <div>
                <h2 id="checkout-title" className="font-display text-xl font-semibold">
                  Settle &amp; Send
                </h2>
                <p className="text-xs text-[#57534E]">
                  {tableLabel} &bull; {cartSummary.count} items &bull;{' '}
                  <span className="num font-bold">{formatRupees(cartSummary.totalPaise)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="min-h-[44px] rounded-full border border-[#E7E0D6] bg-white px-4 text-xs font-bold text-[#1C1917]"
              >
                Close
              </button>
            </div>

            <ul className="my-3 max-h-44 space-y-2 overflow-y-auto rounded-2xl border border-[#E7E0D6] bg-white p-3.5 text-sm">
              {cartSummary.lines.map(({ item, qty }) => (
                <li key={item.id} className="flex justify-between font-medium">
                  <span>
                    {qty}&times; {item.name}
                  </span>
                  <span className="num font-bold">{formatRupees(item.price_paise * qty)}</span>
                </li>
              ))}
            </ul>

            <label htmlFor="kitchen-note" className="block text-xs font-semibold text-[#1C1917]">
              Kitchen Instructions (Optional)
            </label>
            <input
              id="kitchen-note"
              type="text"
              maxLength={240}
              value={customerNote}
              onChange={(e) => setCustomerNote(e.target.value)}
              placeholder="e.g. Less sugar, extra ice, no onion"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 text-base text-[#1C1917]"
            />

            {errorMsg && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#991B1B]"
              >
                {errorMsg}
              </div>
            )}

            <div className="mt-4 space-y-2.5">
              {tenant.allow_upi_pay && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => submitOrder('upi_qr')}
                  className="flex min-h-[52px] w-full items-center justify-between rounded-full bg-[#1C1917] px-5 text-sm font-bold text-[#FAF7F2] hover:bg-[#9A5B13] disabled:opacity-60"
                >
                  <span className="flex items-center gap-2.5">
                    <QrCode className="h-5 w-5 text-[#FDE68A]" aria-hidden="true" />
                    {isSubmitting
                      ? 'Sending Order...'
                      : `Pay via Cafe UPI QR (${formatRupees(cartSummary.totalPaise)})`}
                  </span>
                  <ChefHat className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              {tenant.allow_counter_pay && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => submitOrder('pay_at_counter')}
                  className="flex min-h-[52px] w-full items-center justify-between rounded-full border-[1.5px] border-[#1C1917] bg-white px-5 text-sm font-bold text-[#1C1917] hover:bg-[#F3EDE3] disabled:opacity-60"
                >
                  <span className="flex items-center gap-2.5">
                    <Wallet className="h-5 w-5 text-[#9A5B13]" aria-hidden="true" />
                    Pay at Counter (Cash / Card)
                  </span>
                  <Clock className="h-4 w-4 text-[#57534E]" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
