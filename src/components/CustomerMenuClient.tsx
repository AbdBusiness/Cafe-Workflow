'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Moon,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import type { MenuItemRow, TenantProfile, ThemePreset } from '@/lib/tenant';
import type { OrderPaymentMode, OrderPaymentStatus } from '@/lib/orders';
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
  paymentMode: OrderPaymentMode;
  paymentStatus: OrderPaymentStatus;
  upiUri: string | null;
  upiQrDataUrl: string | null;
}

interface ThemeVisualTokens {
  pageBg: string;
  headerBg: string;
  cardBg: string;
  softBg: string;
  border: string;
  text: string;
  muted: string;
  accentBg: string;
  accentText: string;
  ctaBg: string;
  ctaText: string;
  headingClass: string;
  slipBg: string;
  slipAccent: string;
  editionBadge: string;
}

function getThemeTokens(preset: ThemePreset, tastingEvening: boolean): ThemeVisualTokens {
  switch (preset) {
    case 'letterpress':
      return {
        pageBg: 'bg-[#F4EDE0] text-[#1F1812]',
        headerBg: 'bg-[#F4EDE0]/95 border-[#D7CBB8]',
        cardBg: 'bg-[#FAF5EB] border-[#D7CBB8]',
        softBg: 'bg-[#EBE1CE]',
        border: 'border-[#D7CBB8]',
        text: 'text-[#1F1812]',
        muted: 'text-[#66594A]',
        accentBg: 'bg-[#8B261D] text-[#FAF5EB]',
        accentText: 'text-[#8B261D]',
        ctaBg: 'bg-[#8B261D] hover:bg-[#701D16] text-white',
        ctaText: 'text-white',
        headingClass: 'font-letterpress tracking-normal',
        slipBg: '#FAF5EB',
        slipAccent: 'text-[#8B261D]',
        editionBadge: 'Letterpress Gazette',
      };
    case 'sensory_split':
      return {
        pageBg: 'bg-[#FBF9F5] text-[#171614]',
        headerBg: 'bg-[#FBF9F5]/95 border-[#E6DFD3]',
        cardBg: 'bg-white border-[#E6DFD3]',
        softBg: 'bg-[#F2ECE1]',
        border: 'border-[#E6DFD3]',
        text: 'text-[#171614]',
        muted: 'text-[#655D53]',
        accentBg: 'bg-[#7D633A] text-white',
        accentText: 'text-[#7D633A]',
        ctaBg: 'bg-[#171614] hover:bg-[#7D633A] text-white',
        ctaText: 'text-white',
        headingClass: 'font-salon tracking-tight',
        slipBg: '#FFFDF9',
        slipAccent: 'text-[#7D633A]',
        editionBadge: 'Sensory Salon',
      };
    case 'tasting_slip':
      if (tastingEvening) {
        return {
          pageBg: 'dark-surface bg-[#161412] text-[#F5EFE6]',
          headerBg: 'bg-[#1D1A17]/95 border-[#342E27]',
          cardBg: 'bg-[#211E1A] border-[#342E27]',
          softBg: 'bg-[#2A2520]',
          border: 'border-[#342E27]',
          text: 'text-[#F5EFE6]',
          muted: 'text-[#B5AA9C]',
          accentBg: 'bg-[#D97706] text-[#161412]',
          accentText: 'text-[#FDE68A]',
          ctaBg: 'bg-[#D97706] hover:bg-[#B45309] text-[#161412]',
          ctaText: 'text-[#161412]',
          headingClass: 'font-tasting tracking-tight',
          slipBg: '#FAF7F2',
          slipAccent: 'text-[#B45309]',
          editionBadge: 'Evening Tasting',
        };
      }
      return {
        pageBg: 'bg-[#F7F3EA] text-[#1C1917]',
        headerBg: 'bg-[#F7F3EA]/95 border-[#E2D9C8]',
        cardBg: 'bg-white border-[#E2D9C8]',
        softBg: 'bg-[#EFE8D8]',
        border: 'border-[#E2D9C8]',
        text: 'text-[#1C1917]',
        muted: 'text-[#5E564D]',
        accentBg: 'bg-[#B45309] text-white',
        accentText: 'text-[#B45309]',
        ctaBg: 'bg-[#B45309] hover:bg-[#92400E] text-white',
        ctaText: 'text-white',
        headingClass: 'font-tasting tracking-tight',
        slipBg: '#FAF7F2',
        slipAccent: 'text-[#B45309]',
        editionBadge: 'Daylight Tasting',
      };
    case 'editorial_fudizza':
    default:
      return {
        pageBg: 'bg-[#FAF7F2] text-[#1C1917]',
        headerBg: 'bg-white/95 border-[#E7E0D6]',
        cardBg: 'bg-white border-[#E7E0D6]',
        softBg: 'bg-[#F3EDE3]',
        border: 'border-[#E7E0D6]',
        text: 'text-[#1C1917]',
        muted: 'text-[#57534E]',
        accentBg: 'bg-[#9A5B13] text-white',
        accentText: 'text-[#9A5B13]',
        ctaBg: 'bg-[#9A5B13] hover:bg-[#B45309] text-white',
        ctaText: 'text-white',
        headingClass: 'font-display tracking-tight',
        slipBg: '#FAF7F2',
        slipAccent: 'text-[#9A5B13]',
        editionBadge: 'Editorial Atelier',
      };
  }
}

export function CustomerMenuClient({ tenant, menu, tableLabel, tableToken }: Props) {
  const isTableMode = Boolean(tableLabel && tableToken);
  const activeTheme: ThemePreset =
    tenant.plan_tier === 'standard' ? 'editorial_fudizza' : tenant.theme_preset ?? 'editorial_fudizza';

  const [tastingEvening, setTastingEvening] = useState(false);
  const tokens = useMemo(() => getThemeTokens(activeTheme, tastingEvening), [activeTheme, tastingEvening]);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non_veg' | 'egg'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [focusedDishId, setFocusedDishId] = useState<string | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerNote, setCustomerNote] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [consentCafeOffers, setConsentCafeOffers] = useState(false);
  const [consentPlatformOffers, setConsentPlatformOffers] = useState(false);

  const enabledPaymentModes = useMemo(() => {
    const modes: Array<{ mode: OrderPaymentMode; label: string }> = [];
    if (tenant.allow_upi_pay) modes.push({ mode: 'upi_qr', label: 'UPI QR' });
    if (tenant.allow_cash_pay) modes.push({ mode: 'cash', label: 'Cash' });
    if (tenant.allow_credit_card_pay) modes.push({ mode: 'credit_card', label: 'Credit Card' });
    if (modes.length === 0) {
      modes.push({ mode: 'cash', label: 'Cash' });
    }
    return modes;
  }, [tenant.allow_upi_pay, tenant.allow_cash_pay, tenant.allow_credit_card_pay]);

  const [selectedPayMode, setSelectedPayMode] = useState<OrderPaymentMode>(enabledPaymentModes[0].mode);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<PlacedOrderState | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  useEffect(() => {
    if (!enabledPaymentModes.some((m) => m.mode === selectedPayMode)) {
      setSelectedPayMode(enabledPaymentModes[0].mode);
    }
  }, [enabledPaymentModes, selectedPayMode]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(menu.map((m) => m.category)));
    return ['All', ...unique];
  }, [menu]);

  const signatureItems = useMemo(() => menu.filter((m) => m.is_available).slice(0, 4), [menu]);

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

  const spotlightDish = useMemo(() => {
    const pool = filteredMenu.length > 0 ? filteredMenu : menu;
    if (focusedDishId) {
      const hit = pool.find((m) => m.id === focusedDishId);
      if (hit) return hit;
    }
    return pool.find((m) => m.is_available) ?? pool[0] ?? null;
  }, [filteredMenu, menu, focusedDishId]);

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
          order?: { order_status: string; payment_status: OrderPaymentStatus };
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
          order?: { order_status: string; payment_status: OrderPaymentStatus };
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

  async function submitOrder() {
    if (!tableToken || cartSummary.count === 0 || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableToken,
          paymentMode: selectedPayMode,
          customerNote,
          guestName,
          guestPhone,
          consentCafeOffers,
          consentPlatformOffers,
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
        paymentMode: data.order.payment_mode,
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

  function renderQtyControl(item: MenuItemRow, compact = false) {
    if (!item.is_available) {
      return (
        <span className="whitespace-nowrap rounded-full border border-[#FCA5A5] bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-bold text-[#991B1B]">
          Sold Out
        </span>
      );
    }
    if (!isTableMode) return null;
    const itemQty = cart[item.id] ?? 0;
    if (itemQty === 0) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            adjustQty(item.id, 1);
          }}
          className={`${
            compact ? 'min-h-[34px] px-3' : 'min-h-[38px] min-w-[74px] px-3'
          } rounded-full border border-[#1C1917] bg-white text-xs font-bold text-[#1C1917] shadow-sm transition hover:bg-[#1C1917] hover:text-white`}
        >
          + Add
        </button>
      );
    }
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="inline-flex items-center rounded-full bg-[#1C1917] p-0.5 text-white shadow-md"
        aria-label={`Quantity for ${item.name}`}
      >
        <button
          type="button"
          aria-label={`Decrease ${item.name}`}
          onClick={() => adjustQty(item.id, -1)}
          className="min-h-[34px] min-w-[30px] rounded-full text-sm font-bold hover:bg-white/15"
        >
          &minus;
        </button>
        <span className="num min-w-[20px] text-center text-xs font-bold">{itemQty}</span>
        <button
          type="button"
          aria-label={`Increase ${item.name}`}
          onClick={() => adjustQty(item.id, 1)}
          className="min-h-[34px] min-w-[30px] rounded-full text-sm font-bold hover:bg-white/15"
        >
          +
        </button>
      </div>
    );
  }

  const websiteHref = tenant.external_website_url || '/';
  const maxContentWidth = activeTheme === 'sensory_split' ? 'max-w-5xl' : 'max-w-2xl';

  return (
    <div className={`min-h-screen pb-28 transition-colors ${tokens.pageBg}`}>
      {/* Header tailored cleanly per Theme Preset */}
      <header className={`sticky top-0 z-30 border-b backdrop-blur-md ${tokens.headerBg}`}>
        <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-3.5 ${maxContentWidth}`}>
          <div className="flex items-center gap-3">
            {tenant.logo_url && (
              <img
                src={tenant.logo_url}
                alt={`${tenant.name} logo`}
                className={`h-10 w-10 rounded-full border object-cover ${tokens.border}`}
              />
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className={`${tokens.headingClass} text-xl font-semibold sm:text-2xl ${tokens.text}`}>
                  {tenant.name}
                </h1>
                {activeTheme === 'letterpress' && (
                  <span className="font-mono-slip hidden rounded border border-[#8B261D]/40 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-widest text-[#8B261D] sm:inline-block">
                    Gazette
                  </span>
                )}
              </div>
              <div className={`flex items-center gap-2 text-xs ${tokens.muted}`}>
                <span>{tenant.address.split(',')[0]}</span>
                <span>&bull;</span>
                <a
                  href={websiteHref}
                  className={`inline-flex items-center gap-1 font-semibold hover:underline ${tokens.accentText}`}
                >
                  Cafe Website <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeTheme === 'tasting_slip' && (
              <button
                type="button"
                onClick={() => setTastingEvening((v) => !v)}
                aria-label="Toggle Daylight or Evening palette"
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold ${tokens.border} ${tokens.cardBg}`}
              >
                {tastingEvening ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-[#FDE68A]" aria-hidden="true" />
                    Day
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    Evening
                  </>
                )}
              </button>
            )}

            {isTableMode ? (
              <span className="num rounded-full bg-[#1C1917] px-3.5 py-1.5 text-xs font-semibold text-[#FAF7F2]">
                {tableLabel}
              </span>
            ) : (
              <span className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${tokens.border} ${tokens.softBg} ${tokens.muted}`}>
                Browse Only
              </span>
            )}
          </div>
        </div>

        {!isTableMode && (
          <div className={`border-t px-4 py-2 text-center text-xs font-medium ${tokens.border} ${tokens.softBg}`}>
            Browsing menu only. Dining in? Scan the QR standee on your table to place an order.
          </div>
        )}
      </header>

      <main className={`mx-auto px-4 pt-5 ${maxContentWidth}`}>
        {/* Live Order Tracker Card (Multi-device Table Session + Payment + Google Review CTA) */}
        {activeOrder && (
          <section
            aria-live="polite"
            className="mb-6 rounded-[22px] border border-[#22C55E] bg-white p-5 text-[#1C1917] shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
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

            <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-[#FAF7F2] px-3 py-1.5 text-[11px] font-medium text-[#57534E]">
              <Users className="h-3.5 w-3.5 text-[#9A5B13]" aria-hidden="true" />
              Shared Table Session Open — guests at {tableLabel} can add more rounds from their phones.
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
                    ? 'UPI payment verified by cafe counter ✓'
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

            {(activeOrder.paymentMode === 'cash' || activeOrder.paymentMode === 'pay_at_counter') && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#F7EFE2] px-3.5 py-2.5 text-xs font-semibold text-[#1C1917]">
                <Wallet className="h-4 w-4 shrink-0 text-[#9A5B13]" aria-hidden="true" />
                {activeOrder.paymentStatus === 'verified_paid'
                  ? 'Cash payment settled & verified ✓'
                  : 'Cash selected — settle cleanly at the table or counter.'}
              </div>
            )}

            {activeOrder.paymentMode === 'credit_card' && (
              <div
                className={`mt-3 flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                  activeOrder.paymentStatus === 'verified_paid'
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : activeOrder.paymentStatus === 'card_failed'
                    ? 'bg-[#FEE2E2] text-[#991B1B]'
                    : 'bg-[#CCFBF1] text-[#0F766E]'
                }`}
              >
                <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {activeOrder.paymentStatus === 'card_requested' &&
                    'Credit Card requested — staff is bringing the card swipe machine to your table.'}
                  {activeOrder.paymentStatus === 'card_processing' &&
                    'Card machine swiping at table...'}
                  {activeOrder.paymentStatus === 'verified_paid' &&
                    'Credit Card payment verified ✓'}
                  {activeOrder.paymentStatus === 'card_failed' &&
                    'Card swipe could not complete — please ask staff to retry or settle via UPI/Cash.'}
                </span>
              </div>
            )}

            {/* Post-Payment / Visit Google Review Prompt */}
            {tenant.google_reviews_url && (
              <a
                href={tenant.google_reviews_url}
                target="_blank"
                rel="noopener noreferrer"
                className={`mt-3 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold transition ${
                  activeOrder.paymentStatus === 'verified_paid'
                    ? 'border-[#F59E0B] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]'
                    : 'border-[#E7E0D6] bg-[#FAF7F2] text-[#1C1917] hover:bg-[#F3EDE3]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
                  Enjoying {tenant.name}? Tap to leave a Google Review
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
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

        {/* Preset 2 (`letterpress`): Double-Ruled Gazette Dish Inspector Spread */}
        {activeTheme === 'letterpress' && spotlightDish && (
          <section className={`mb-6 border-y-2 border-[#1F1812] py-4`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#D7CBB8] pb-2">
              <span className="font-mono-slip text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8B261D]">
                Dish Inspector &bull; Tap any dish below to inspect
              </span>
              <span className="font-mono-slip text-[11px] text-[#66594A]">{spotlightDish.category}</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-12 sm:items-center">
              <div className="sm:col-span-5">
                <img
                  src={spotlightDish.image_url || getDishImage(spotlightDish.category, spotlightDish.name)}
                  alt={spotlightDish.name}
                  className="h-48 w-full rounded-sm border border-[#1F1812] object-cover"
                />
              </div>
              <div className="space-y-2.5 sm:col-span-7">
                <FssaiMark flag={spotlightDish.dietary_flag} />
                <h2 className="font-letterpress text-3xl leading-none text-[#1F1812]">{spotlightDish.name}</h2>
                <p className="text-sm leading-relaxed text-[#66594A]">
                  {spotlightDish.description || 'Crafted fresh to order in our kitchen.'}
                </p>
                <div className="flex items-center justify-between pt-2">
                  <span className="font-mono-slip text-lg font-bold text-[#8B261D]">
                    {formatRupees(spotlightDish.price_paise)}
                  </span>
                  {renderQtyControl(spotlightDish, true)}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Preset 1 (`editorial_fudizza`) Chef's Signatures Strip */}
        {activeTheme === 'editorial_fudizza' && !searchTerm && selectedCategory === 'All' && signatureItems.length > 0 && (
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

        {/* Split Layout Wrapper for Preset 3 (`sensory_split`), single column for others */}
        <div className={activeTheme === 'sensory_split' ? 'grid gap-6 md:grid-cols-12 md:items-start' : ''}>
          {activeTheme === 'sensory_split' && spotlightDish && (
            <aside className="md:sticky md:top-24 md:col-span-5">
              <div className="overflow-hidden rounded-[26px] border border-[#E6DFD3] bg-white shadow-sm">
                <img
                  src={spotlightDish.image_url || getDishImage(spotlightDish.category, spotlightDish.name)}
                  alt={spotlightDish.name}
                  className="h-56 w-full object-cover md:h-72"
                />
                <div className="space-y-2 p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-slip text-[11px] uppercase tracking-widest text-[#7D633A]">
                      In Spotlight
                    </span>
                    <FssaiMark flag={spotlightDish.dietary_flag} />
                  </div>
                  <h2 className="font-salon text-2xl font-bold text-[#171614]">{spotlightDish.name}</h2>
                  <p className="text-xs leading-relaxed text-[#655D53]">
                    {spotlightDish.description || 'Tap any dish across courses to preview it on stage.'}
                  </p>
                  <div className="flex items-center justify-between pt-2">
                    <span className="num text-base font-bold text-[#171614]">
                      {formatRupees(spotlightDish.price_paise)}
                    </span>
                    {renderQtyControl(spotlightDish, true)}
                  </div>
                </div>
              </div>
            </aside>
          )}

          <div className={activeTheme === 'sensory_split' ? 'md:col-span-7' : ''}>
            {/* Search & Dietary Filters */}
            <div className="mb-3 flex flex-col gap-2.5">
              <div className="relative">
                <Search
                  className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${tokens.muted}`}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search coffee, sourdough, woodfire..."
                  aria-label="Search menu items"
                  className={`min-h-[46px] w-full rounded-2xl border pl-10 pr-4 text-base placeholder:text-[#78716C] ${tokens.border} ${tokens.cardBg} ${tokens.text}`}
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
                        : `${tokens.border} ${tokens.cardBg} ${tokens.text}`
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
                      ? `border-transparent ${tokens.accentBg}`
                      : `${tokens.border} ${tokens.cardBg} ${tokens.text}`
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Dish Listing rendered to fit Theme Preset cleanly */}
            {filteredMenu.length === 0 ? (
              <div className={`rounded-2xl border p-6 text-center text-sm ${tokens.border} ${tokens.cardBg} ${tokens.muted}`}>
                No matching dishes found. Try clearing your filter.
              </div>
            ) : activeTheme === 'tasting_slip' ? (
              <div className="grid gap-3.5 sm:grid-cols-2">
                {filteredMenu.map((item, idx) => {
                  const imgSrc = item.image_url || getDishImage(item.category, item.name);
                  return (
                    <article
                      key={item.id}
                      className={`flex flex-col justify-between overflow-hidden rounded-[22px] border transition ${
                        item.is_available ? tokens.cardBg : `${tokens.border} ${tokens.softBg} opacity-75`
                      }`}
                    >
                      <div>
                        <div className="relative h-36 w-full overflow-hidden">
                          <img
                            src={imgSrc}
                            alt={item.name}
                            loading="lazy"
                            className={`h-full w-full object-cover ${!item.is_available ? 'grayscale' : ''}`}
                          />
                          <span className="font-mono-slip absolute left-3 top-3 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            NO. {String(idx + 1).padStart(2, '0')}
                          </span>
                        </div>
                        <div className="p-4 pb-2">
                          <div className="flex items-center justify-between gap-2">
                            <FssaiMark flag={item.dietary_flag} />
                            <span className={`font-mono-slip text-[10px] uppercase ${tokens.muted}`}>
                              {item.category}
                            </span>
                          </div>
                          <h3 className={`mt-1.5 text-lg font-bold ${tokens.headingClass} ${tokens.text}`}>
                            {item.name}
                          </h3>
                          {item.description && (
                            <p className={`mt-1 line-clamp-2 text-xs ${tokens.muted}`}>{item.description}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-dashed border-current/15 px-4 py-3">
                        <span className={`font-mono-slip text-sm font-bold ${tokens.accentText}`}>
                          {formatRupees(item.price_paise)}
                        </span>
                        {renderQtyControl(item, true)}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                {filteredMenu.map((item) => {
                  const itemQty = cart[item.id] ?? 0;
                  const imgSrc = item.image_url || getDishImage(item.category, item.name);
                  const isFocused = focusedDishId === item.id;
                  return (
                    <article
                      key={item.id}
                      onClick={() => {
                        if (activeTheme === 'letterpress' || activeTheme === 'sensory_split') {
                          setFocusedDishId(item.id);
                        }
                      }}
                      className={`flex items-center justify-between gap-4 border p-4 transition ${
                        activeTheme === 'letterpress' ? 'rounded-sm' : 'rounded-[20px]'
                      } ${
                        item.is_available ? tokens.cardBg : `${tokens.border} ${tokens.softBg}`
                      } ${isFocused ? 'ring-2 ring-[#9A5B13]' : ''}`}
                    >
                      <div className="min-w-0 flex-1">
                        <FssaiMark flag={item.dietary_flag} />
                        <h3 className={`mt-1 text-[16px] font-bold ${tokens.headingClass} ${tokens.text}`}>
                          {item.name}
                        </h3>
                        {item.description && (
                          <p className={`mt-0.5 text-xs ${tokens.muted}`}>{item.description}</p>
                        )}
                        <div className={`num mt-2.5 text-[15px] font-bold ${tokens.text}`}>
                          {formatRupees(item.price_paise)}
                        </div>
                      </div>

                      {/* Dish Photo + Overlapping Control Pill */}
                      <div className="relative shrink-0 pb-3">
                        <img
                          src={imgSrc}
                          alt={item.name}
                          loading="lazy"
                          className={`h-[88px] w-[88px] border object-cover ${
                            activeTheme === 'letterpress' ? 'rounded-sm border-[#1F1812]' : 'rounded-2xl border-[#E7E0D6]'
                          } ${!item.is_available ? 'grayscale opacity-60' : ''}`}
                        />

                        {!item.is_available ? (
                          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#FCA5A5] bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-bold text-[#991B1B]">
                            Sold Out
                          </span>
                        ) : !isTableMode ? null : itemQty === 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              adjustQty(item.id, 1);
                            }}
                            className="absolute -bottom-1 left-1/2 min-h-[38px] min-w-[74px] -translate-x-1/2 rounded-full border border-[#1C1917] bg-white px-3 text-xs font-bold text-[#1C1917] shadow-md hover:bg-[#1C1917] hover:text-white"
                          >
                            + Add
                          </button>
                        ) : (
                          <div
                            onClick={(e) => e.stopPropagation()}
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
            )}
          </div>
        </div>
      </main>

      {/* Obsidian Sticky Cart Dock */}
      {isTableMode && cartSummary.count > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#332E29] bg-[#1C1917] text-[#FAF7F2] shadow-2xl">
          <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-3 ${maxContentWidth}`}>
            <span role="status" aria-atomic="true" className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 text-[#FDE68A]" aria-hidden="true" />
              {cartSummary.count} {cartSummary.count === 1 ? 'item' : 'items'} &bull;{' '}
              <span className="num font-bold">{formatRupees(cartSummary.totalPaise)}</span>
            </span>
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className={`min-h-[44px] rounded-full px-5 text-sm font-bold transition ${tokens.ctaBg}`}
            >
              Review Table Order &rarr;
            </button>
          </div>
        </div>
      )}

      {/* Unified Perforated `Table Order` Slip Modal across ALL Themes */}
      {isCheckoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-title"
        >
          <div
            className="my-auto w-full max-w-md shadow-2xl"
            style={{ ['--slip-bg' as string]: tokens.slipBg }}
          >
            {/* Top Serrated Perforated Edge */}
            <div className="slip-serrated-top h-2.5 w-full" aria-hidden="true" />

            <div className="max-h-[85vh] overflow-y-auto px-5 pb-6 pt-3 text-[#1C1917]" style={{ backgroundColor: tokens.slipBg }}>
              <div className="flex items-start justify-end">
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(false)}
                  className="min-h-[34px] rounded-full border border-[#E7E0D6] bg-white px-3 text-[11px] font-bold text-[#1C1917]"
                >
                  Close
                </button>
              </div>

              {/* Slip Header */}
              <div className="text-center">
                <div className={`${tokens.headingClass} text-2xl font-bold uppercase tracking-wide text-[#1C1917]`}>
                  {tenant.name}
                </div>
                <div id="checkout-title" className={`font-script text-2xl ${tokens.slipAccent}`}>
                  Table Order
                </div>
                <div className="font-mono-slip mt-1 text-[11px] uppercase tracking-[0.14em] text-[#57534E]">
                  {(tableLabel || 'TABLE').toUpperCase()} &bull; {cartSummary.count} ITEM{cartSummary.count === 1 ? '' : 'S'}
                </div>
              </div>

              <hr className="my-3.5 border-t-[1.5px] border-[#1C1917]" />

              {/* Slip Items with Inline Steppers */}
              <ul className="divide-y divide-dashed divide-[#D6CEC2]">
                {cartSummary.lines.map(({ item, qty }) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-[#1C1917]">{item.name}</div>
                      <div className="font-mono-slip text-[11px] text-[#57534E]">
                        {formatRupees(item.price_paise)} each
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.name}`}
                        onClick={() => adjustQty(item.id, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[#1C1917] bg-white text-sm font-bold hover:bg-[#F3EDE3]"
                      >
                        &minus;
                      </button>
                      <span className="font-mono-slip min-w-[20px] text-center text-xs font-bold">{qty}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.name}`}
                        onClick={() => adjustQty(item.id, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[#1C1917] bg-white text-sm font-bold hover:bg-[#F3EDE3]"
                      >
                        +
                      </button>
                    </div>

                    <div className="font-mono-slip min-w-[54px] text-right text-sm font-bold text-[#1C1917]">
                      {formatRupees(item.price_paise * qty)}
                    </div>
                  </li>
                ))}
              </ul>

              <hr className="my-2.5 border-t-[1.5px] border-[#1C1917]" />

              <div className="flex items-center justify-between py-1">
                <span className="font-mono-slip text-sm font-semibold uppercase tracking-wider text-[#1C1917]">
                  BILL TOTAL
                </span>
                <span className="font-mono-slip text-lg font-bold text-[#1C1917]">
                  {formatRupees(cartSummary.totalPaise)}
                </span>
              </div>

              <div className="my-2.5 border-t border-dashed border-[#D6CEC2]" />

              {/* Kitchen Instructions + Optional Guest Contact for CRM */}
              <div className="space-y-2.5">
                <input
                  id="kitchen-note"
                  type="text"
                  maxLength={240}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Kitchen instructions (e.g. less sugar, extra ice)"
                  aria-label="Kitchen Instructions"
                  className="min-h-[40px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#1C1917]"
                />

                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    maxLength={64}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your Name (optional)"
                    aria-label="Your Name"
                    className="min-h-[40px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#1C1917]"
                  />
                  <input
                    type="tel"
                    maxLength={24}
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="Phone / WhatsApp (optional)"
                    aria-label="Phone Number"
                    className="min-h-[40px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#1C1917]"
                  />
                </div>

                {/* Unbundled, Unchecked-by-default Explicit Consent Checkboxes + Privacy Notice */}
                <p className="text-[10px] leading-snug text-[#78716C]">
                  Optional phone is used for table order coordination unless you opt into offers below.{' '}
                  <a
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline hover:text-[#1C1917]"
                  >
                    Privacy Notice &amp; Opt-Out
                  </a>
                </p>

                <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-[11px] leading-snug text-[#57534E]">
                  <input
                    type="checkbox"
                    checked={consentCafeOffers}
                    onChange={(e) => setConsentCafeOffers(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D6CEC2]"
                  />
                  <span>
                    Receive promotional WhatsApp offers &amp; seasonal updates from {tenant.name} (optional)
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-[#57534E]">
                  <input
                    type="checkbox"
                    checked={consentPlatformOffers}
                    onChange={(e) => setConsentPlatformOffers(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D6CEC2]"
                  />
                  <span>
                    Receive curated offers from partner cafes via TheABDTech Dine Club (optional)
                  </span>
                </label>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#991B1B]"
                >
                  {errorMsg}
                </div>
              )}

              {/* Payment Mode Pill Selector */}
              <div className="mt-4">
                <div className="font-mono-slip mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#57534E]">
                  PAYMENT MODE
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {enabledPaymentModes.map(({ mode, label }) => {
                    const active = selectedPayMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedPayMode(mode)}
                        className={`min-h-[40px] rounded-xl border px-2 text-xs font-bold transition ${
                          active
                            ? 'border-[#1C1917] bg-[#1C1917] text-white'
                            : 'border-[#D6CEC2] bg-white text-[#1C1917] hover:bg-[#FAF7F2]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary CTA */}
              <button
                type="button"
                disabled={isSubmitting || cartSummary.count === 0}
                onClick={submitOrder}
                className={`mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold shadow-md transition disabled:opacity-60 ${tokens.ctaBg}`}
              >
                {isSubmitting ? 'Sending to Kitchen...' : 'Punch Order to Kitchen →'}
              </button>
            </div>

            {/* Bottom Serrated Perforated Edge */}
            <div className="slip-serrated-bottom h-2.5 w-full" aria-hidden="true" />
          </div>
        </div>
      )}
    </div>
  );
}
