'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  Camera,
  Download,
  ExternalLink,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { formatRupees } from '@/lib/pricing';
import { getDishImage } from '@/lib/dishImages';
import { compressImageToDataUrl } from '@/lib/imageUpload';
import type { MenuItemRow, TableRow, TenantProfile } from '@/lib/tenant';

type TimeRange = 'today' | '7w' | 'mtd' | 'qtd' | 'ytd';
type PaymentFilter = 'all' | 'upi_qr' | 'pay_at_counter';

interface OrderLedgerRow {
  id: string;
  order_number: number;
  table_label: string;
  subtotal_paise: number;
  payment_mode: string;
  payment_status: string;
  order_status: string;
  created_at: string;
  items_json: Array<{ name: string; quantity: number }>;
}

interface OverviewData {
  tenant: TenantProfile;
  menu: MenuItemRow[];
  tables: TableRow[];
  staffPins: Array<{ id: string; label: string; is_active: boolean }>;
  recentOrders: OrderLedgerRow[];
  summary: {
    totalOrders: number;
    totalPaise: number;
    upiPaise: number;
    counterPaise: number;
  };
}

function interpolateWholeCount(target: number, progress: number): number {
  if (target <= 0 || progress <= 0) return 0;
  if (progress >= 1) return target;
  return Math.min(target, Math.floor(target * progress));
}

function formatAnimatedRupees(targetPaise: number, progress: number): string {
  if (targetPaise <= 0 || progress <= 0) return '₹0';
  if (progress >= 1) return formatRupees(targetPaise);
  const targetWholeRupees = Math.floor(targetPaise / 100);
  if (targetWholeRupees > 0) {
    const stepRupees = Math.min(targetWholeRupees, Math.floor(targetWholeRupees * progress));
    return `₹${stepRupees}`;
  }
  const stepPaise = Math.min(targetPaise, Math.floor(targetPaise * progress));
  return formatRupees(stepPaise);
}

function useLedgerProgress(animKey: string | null, durationMs = 650): number {
  const [animState, setAnimState] = useState<{ key: string | null; progress: number }>({
    key: animKey,
    progress: 0,
  });

  useEffect(() => {
    if (!animKey) {
      setAnimState({ key: null, progress: 0 });
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setAnimState({ key: animKey, progress: 1 });
      return;
    }

    let rafId = 0;
    const start = performance.now();
    setAnimState({ key: animKey, progress: 0 });

    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / durationMs));
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimState({ key: animKey, progress: t >= 1 ? 1 : eased });
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [animKey, durationMs]);

  if (!animKey) return 0;
  return animState.key === animKey ? animState.progress : 0;
}

export function OwnerAdminClient({
  initialAuthed,
  showDemoHint,
}: {
  initialAuthed: boolean;
  showDemoHint: boolean;
}) {
  const [authed, setAuthed] = useState(initialAuthed);
  const [email, setEmail] = useState('owner@mykonoscafe.local');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'ledger' | 'menu' | 'qrs' | 'profile' | 'billing'>('ledger');
  const [timeRange, setTimeRange] = useState<TimeRange>('today');
  const [payFilter, setPayFilter] = useState<PaymentFilter>('all');
  const [data, setData] = useState<OverviewData | null>(null);
  const [menuSearch, setMenuSearch] = useState('');
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [ledgerVisit, setLedgerVisit] = useState(1);
  const [loadedFilterKey, setLoadedFilterKey] = useState<string | null>(null);
  const overviewReqRef = useRef(0);

  // Add Menu Item State
  const [newItemName, setNewItemName] = useState('');
  const [newItemCat, setNewItemCat] = useState('Cold Coffee');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemFlag, setNewItemFlag] = useState<'veg' | 'non_veg' | 'egg'>('veg');
  const [newItemImage, setNewItemImage] = useState('');

  // Inline menu edit state
  const [editingDescId, setEditingDescId] = useState<string | null>(null);
  const [editingDescVal, setEditingDescVal] = useState('');

  const [newTableLabel, setNewTableLabel] = useState('');

  const [profileForm, setProfileForm] = useState({
    name: '',
    tagline: '',
    address: '',
    hours: '',
    googleMapsUrl: '',
    googleReviewsUrl: '',
    googleRating: '',
    externalWebsiteUrl: '',
    logoUrl: '',
    coverUrl: '',
    upiVpa: '',
    upiMerchantName: '',
    staticQrDataUrl: '',
    allowCounterPay: true,
    allowUpiPay: true,
    newStaffPin: '',
  });

  const qrTokensKeyRef = useRef<string>('');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadOverview = useCallback(
    async (silent = false) => {
      const reqId = ++overviewReqRef.current;
      const filterKey = `${timeRange}:${payFilter}`;
      const res = await fetch(
        `/api/admin/overview?range=${encodeURIComponent(timeRange)}&pay=${encodeURIComponent(payFilter)}`,
        { cache: 'no-store' }
      );
      if (reqId !== overviewReqRef.current) return;
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as OverviewData;
      if (reqId !== overviewReqRef.current) return;
      setData(json);
      setLoadedFilterKey(filterKey);
      if (!silent && json.tenant) {
        setProfileForm({
          name: json.tenant.name,
          tagline: json.tenant.tagline,
          address: json.tenant.address,
          hours: json.tenant.hours,
          googleMapsUrl: json.tenant.google_maps_url,
          googleReviewsUrl: json.tenant.google_reviews_url,
          googleRating: json.tenant.google_rating,
          externalWebsiteUrl: json.tenant.external_website_url,
          logoUrl: json.tenant.logo_url,
          coverUrl: json.tenant.cover_url,
          upiVpa: json.tenant.upi_vpa,
          upiMerchantName: json.tenant.upi_merchant_name,
          staticQrDataUrl: json.tenant.static_qr_data_url,
          allowCounterPay: json.tenant.allow_counter_pay,
          allowUpiPay: json.tenant.allow_upi_pay,
          newStaffPin: '',
        });
      }
      const tokensKey = json.tables.map((t) => `${t.id}:${t.table_token}`).join('|');
      if (tokensKey !== qrTokensKeyRef.current) {
        qrTokensKeyRef.current = tokensKey;
        const origin = window.location.origin;
        const qrs: Record<string, string> = {};
        for (const t of json.tables) {
          qrs[t.id] = await QRCode.toDataURL(`${origin}/m/${t.table_token}`, { width: 160, margin: 1 });
        }
        setQrPreviews(qrs);
      }
    },
    [timeRange, payFilter]
  );

  useEffect(() => {
    if (!authed) return;
    void loadOverview(false);

    const es = new EventSource('/api/staff/events');
    es.onopen = () => setLiveConnected(true);
    es.onerror = () => setLiveConnected(false);

    const onOrderChange = () => {
      setLiveConnected(true);
      void loadOverview(true);
    };
    es.addEventListener('order_created', onOrderChange);
    es.addEventListener('order_updated', onOrderChange);

    const pollId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOverview(true);
      }
    }, 4000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadOverview(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(pollId);
      es.close();
      setLiveConnected(false);
    };
  }, [authed, loadOverview]);

  const selectTab = (tab: typeof activeTab) => {
    if (tab === 'ledger' && activeTab !== 'ledger') {
      setLedgerVisit((v) => v + 1);
    }
    setActiveTab(tab);
  };

  const currentFilterKey = `${timeRange}:${payFilter}`;
  const isFilterSynced = Boolean(data) && loadedFilterKey === currentFilterKey;
  const ledgerAnimKey =
    activeTab === 'ledger' && isFilterSynced ? `${ledgerVisit}:${loadedFilterKey}` : null;
  const ledgerProgress = useLedgerProgress(ledgerAnimKey);

  const totalPaise = isFilterSynced ? (data?.summary.totalPaise ?? 0) : 0;
  const totalOrders = isFilterSynced ? (data?.summary.totalOrders ?? 0) : 0;
  const upiPaise = isFilterSynced ? (data?.summary.upiPaise ?? 0) : 0;
  const counterPaise = isFilterSynced ? (data?.summary.counterPaise ?? 0) : 0;
  const upiPct = totalPaise > 0 ? Math.round((upiPaise / totalPaise) * 100) : 0;
  const counterPct = totalPaise > 0 ? 100 - upiPct : 0;

  const animatedTotalText = formatAnimatedRupees(totalPaise, ledgerProgress);
  const animatedOrders = interpolateWholeCount(totalOrders, ledgerProgress);
  const animatedUpiPct = interpolateWholeCount(upiPct, ledgerProgress);
  const animatedCounterPct = interpolateWholeCount(counterPct, ledgerProgress);
  const animatedUpiText = formatAnimatedRupees(upiPaise, ledgerProgress);
  const animatedCounterText = formatAnimatedRupees(counterPaise, ledgerProgress);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch('/api/auth/owner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (!res.ok) {
      setAuthError(json.error || 'Invalid credentials');
      return;
    }
    setAuthed(true);
    setPassword('');
  }

  async function handleLogout() {
    await fetch('/api/auth/owner', { method: 'DELETE' });
    setAuthed(false);
    setData(null);
  }

  async function toggleStock(item: MenuItemRow) {
    const res = await fetch('/api/admin/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, isAvailable: !item.is_available }),
    });
    if (res.ok) {
      notify(`${item.name} marked ${!item.is_available ? 'In Stock' : 'Sold Out'}`);
      await loadOverview(true);
    }
  }

  async function updatePrice(item: MenuItemRow, rupeesStr: string) {
    const priceRupees = Number(rupeesStr);
    if (!Number.isFinite(priceRupees) || priceRupees < 0) return;
    const res = await fetch('/api/admin/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, priceRupees }),
    });
    if (res.ok) {
      notify(`Updated ${item.name} to ₹${priceRupees}`);
      await loadOverview(true);
    }
  }

  async function saveDescription(item: MenuItemRow) {
    const res = await fetch('/api/admin/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, description: editingDescVal }),
    });
    if (res.ok) {
      setEditingDescId(null);
      notify(`Updated description for ${item.name}`);
      await loadOverview(true);
    }
  }

  async function handleMenuItemPhotoChange(item: MenuItemRow, file: File | undefined) {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 480, 0.8);
      const res = await fetch('/api/admin/menu', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, imageUrl: dataUrl }),
      });
      if (res.ok) {
        notify(`Updated photo for ${item.name}`);
        await loadOverview(true);
      }
    } catch {
      notify('Could not process image file');
    }
  }

  async function addMenuItem(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: newItemCat,
        name: newItemName,
        description: newItemDesc,
        priceRupees: Number(newItemPrice),
        dietaryFlag: newItemFlag,
        imageUrl: newItemImage,
      }),
    });
    if (res.ok) {
      setNewItemName('');
      setNewItemDesc('');
      setNewItemPrice('');
      setNewItemImage('');
      notify('Added new menu item');
      await loadOverview(true);
    }
  }

  async function addTable(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableLabel: newTableLabel }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || 'Could not add table');
      return;
    }
    setNewTableLabel('');
    notify('Table created with signed QR token');
    await loadOverview(true);
  }

  async function rotateTableQr(table: TableRow) {
    const res = await fetch('/api/admin/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: table.id, rotate: true }),
    });
    if (res.ok) {
      notify(`Rotated ${table.table_label} QR — old QR is now invalid`);
      await loadOverview(true);
    }
  }

  async function saveProfileAndBilling(e: React.FormEvent) {
    e.preventDefault();
    if (!profileForm.allowUpiPay && !profileForm.allowCounterPay) {
      notify('At least one payment method (UPI QR or Pay at Counter) must stay enabled');
      return;
    }
    const payload: Record<string, unknown> = { ...profileForm };
    if (!profileForm.newStaffPin.trim()) {
      delete payload.newStaffPin;
    }
    const res = await fetch('/api/admin/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || 'Update failed');
      return;
    }
    setProfileForm((p) => ({ ...p, newStaffPin: '' }));
    notify('Saved cafe settings');
    await loadOverview(false);
  }

  if (!authed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] p-4 text-[#1C1917]">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-3xl border border-[#E7E0D6] bg-white p-7 shadow-lg"
        >
          <span className="font-script block text-2xl text-[#9A5B13]">Editorial Atelier</span>
          <h1 className="font-display mt-0.5 text-2xl font-semibold uppercase tracking-tight">
            Cafe Owner Console
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">Sign in to oversee revenue, menu, QRs, and profile</p>

          <label htmlFor="owner-email" className="mt-5 block text-xs font-semibold text-[#57534E]">
            Owner Email
          </label>
          <input
            id="owner-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 min-h-[46px] w-full rounded-xl border border-[#E7E0D6] px-3.5 text-base"
          />

          <label htmlFor="owner-pass" className="mt-3 block text-xs font-semibold text-[#57534E]">
            Password
          </label>
          <input
            id="owner-pass"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mt-1 min-h-[46px] w-full rounded-xl border border-[#E7E0D6] px-3.5 text-base"
          />

          {authError && (
            <div role="alert" className="mt-3 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#991B1B]">
              {authError}
            </div>
          )}

          <button
            type="submit"
            className="mt-5 min-h-[48px] w-full rounded-full bg-[#1C1917] px-4 text-sm font-bold text-[#FAF7F2] hover:bg-[#9A5B13]"
          >
            Sign In to Owner Console
          </button>
          {showDemoHint && (
            <p className="mt-3 text-center text-xs text-[#57534E]">
              Demo Password: <span className="font-semibold text-[#1C1917]">Mykonos@2026!</span>
            </p>
          )}
        </form>
      </main>
    );
  }

  const filteredMenu = (data?.menu ?? []).filter(
    (m) =>
      m.name.toLowerCase().includes(menuSearch.trim().toLowerCase()) ||
      m.category.toLowerCase().includes(menuSearch.trim().toLowerCase())
  );

  const navItems: Array<[typeof activeTab, string]> = [
    ['ledger', 'Revenue & Ledger'],
    ['menu', 'Menu & Availability'],
    ['qrs', 'Table QR Studio'],
    ['profile', 'Cafe Profile & Site'],
    ['billing', 'UPI & Staff PINs'],
  ];

  const rangeOptions: Array<[TimeRange, string]> = [
    ['today', 'Today'],
    ['7w', '7 Weeks'],
    ['mtd', 'MTD'],
    ['qtd', 'QTD'],
    ['ytd', 'YTD'],
  ];

  const payOptions: Array<[PaymentFilter, string]> = [
    ['all', 'All Payments'],
    ['upi_qr', 'UPI Only'],
    ['pay_at_counter', 'Counter Only'],
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917] md:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between bg-[#1C1917] p-6 text-[#FAF7F2] md:flex">
        <div>
          <span className="font-script block text-2xl text-[#FDE68A]">Owner Console</span>
          <h1 className="font-display mt-0.5 text-2xl font-semibold uppercase tracking-tight text-white">
            {data?.tenant.name ?? 'The Mykonos'}
          </h1>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold">
            <span className={`h-2 w-2 rounded-full ${liveConnected ? 'bg-[#4ADE80]' : 'bg-[#F59E0B]'}`} />
            {liveConnected ? 'Live Sync Active' : 'Auto-Sync'}
          </div>

          <nav className="mt-8 space-y-1.5" aria-label="Owner sections">
            {navItems.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={activeTab === key}
                onClick={() => selectTab(key)}
                className={`block min-h-[44px] w-full rounded-xl px-3.5 text-left text-sm font-semibold transition ${
                  activeTab === key
                    ? 'bg-[#9A5B13] text-white'
                    : 'text-[#D6D3D1] hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-[#E7E5E4] hover:bg-white/10"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </button>
      </aside>

      {/* Mobile Header */}
      <header className="border-b border-[#E7E0D6] bg-white px-4 py-3 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-lg font-semibold">{data?.tenant.name ?? 'Owner Console'}</h1>
            <p className="text-xs text-[#57534E]">
              {liveConnected ? 'Live Sync Active' : 'Auto-Sync'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#E7E0D6] px-3 text-xs font-semibold"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Logout
          </button>
        </div>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {navItems.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={activeTab === key}
              onClick={() => selectTab(key)}
              className={`min-h-[40px] shrink-0 rounded-full border px-3.5 text-xs font-semibold ${
                activeTab === key
                  ? 'border-[#1C1917] bg-[#1C1917] text-white'
                  : 'border-[#E7E0D6] bg-[#FAF7F2] text-[#1C1917]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Floating Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-2xl border border-[#22C55E] bg-[#1C1917] px-4 py-3 text-sm font-semibold text-[#FAF7F2] shadow-xl"
        >
          {toast}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-8">
        <div className="mx-auto max-w-5xl">
          {/* TAB 1: REVENUE & LEDGER */}
          {activeTab === 'ledger' && data && (
            <section className="space-y-5">
              {/* Timeframe + Payment Filters */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[#E7E0D6] bg-white p-4">
                <div className="flex flex-wrap gap-1.5" aria-label="Timeframe filters">
                  {rangeOptions.map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={timeRange === key}
                      onClick={() => setTimeRange(key)}
                      className={`min-h-[40px] rounded-full px-4 text-xs font-bold transition ${
                        timeRange === key
                          ? 'bg-[#1C1917] text-[#FAF7F2]'
                          : 'border border-[#E7E0D6] bg-[#FAF7F2] text-[#1C1917] hover:bg-[#F3EDE3]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5" aria-label="Payment filters">
                  {payOptions.map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={payFilter === key}
                      onClick={() => setPayFilter(key)}
                      className={`min-h-[40px] rounded-full px-3.5 text-xs font-bold transition ${
                        payFilter === key
                          ? 'bg-[#9A5B13] text-white'
                          : 'border border-[#E7E0D6] bg-white text-[#57534E] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                {/* Animated Revenue & Ratio Bar Card */}
                <div className="rounded-[22px] border border-[#E7E0D6] bg-white p-6 shadow-xs lg:col-span-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[#57534E]">
                        {rangeOptions.find((r) => r[0] === timeRange)?.[1]} Revenue &bull;{' '}
                        <span className="num font-bold text-[#1C1917]">{animatedOrders}</span> Orders
                      </div>
                      <div className="num mt-1 text-4xl font-bold tracking-tight text-[#1C1917]">
                        {animatedTotalText}
                      </div>
                    </div>
                    <a
                      href="/api/admin/export-csv"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1C1917] px-4 text-xs font-bold text-white hover:bg-[#9A5B13]"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Export CSV
                    </a>
                  </div>

                  {/* Animated Filling Split Bar (reveals strictly from left start 0% -> 100%) */}
                  <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-[#E7E0D6]">
                    <div
                      className="flex h-full w-full"
                      style={{
                        clipPath: `inset(0 ${Math.max(0, 100 - ledgerProgress * 100)}% 0 0)`,
                      }}
                    >
                      <div style={{ width: `${upiPct}%` }} className="h-full bg-[#1C1917]" />
                      <div style={{ width: `${counterPct}%` }} className="h-full bg-[#9A5B13]" />
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-xs text-[#57534E]">
                    <span>
                      <strong className="num text-[#1C1917]">{animatedUpiPct}%</strong> Direct UPI QR (
                      <span className="num font-semibold">{animatedUpiText}</span>)
                    </span>
                    <span>
                      <strong className="num text-[#9A5B13]">{animatedCounterPct}%</strong> Pay at Counter (
                      <span className="num font-semibold">{animatedCounterText}</span>)
                    </span>
                  </div>
                </div>

                {/* Settlement Summary Card */}
                <div className="rounded-[22px] border border-[#E7E0D6] bg-white p-6 shadow-xs">
                  <div className="text-xs font-semibold text-[#57534E]">Platform Commission</div>
                  <div className="num mt-1 text-3xl font-bold tracking-tight text-[#166534]">0%</div>
                  <p className="mt-2 text-xs text-[#57534E]">
                    All UPI settlements go directly to{' '}
                    <span className="font-semibold text-[#1C1917]">{data.tenant.upi_vpa}</span>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerVisit((v) => v + 1);
                      void loadOverview(true);
                    }}
                    className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#E7E0D6] px-4 text-xs font-semibold hover:bg-[#FAF7F2]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Refresh Ledger
                  </button>
                </div>
              </div>

              <div className="rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                <h2 className="font-display text-lg font-semibold">Orders Ledger</h2>
                <div className="mt-3 divide-y divide-[#F3EDE3]">
                  {data.recentOrders.length === 0 && (
                    <p className="py-8 text-center text-sm text-[#57534E]">
                      No orders found for this timeframe &amp; payment filter.
                    </p>
                  )}
                  {data.recentOrders.map((ord) => (
                    <div key={ord.id} className="flex flex-wrap items-center justify-between gap-2 py-3.5 text-sm">
                      <div>
                        <span className="num font-bold">Order #{ord.order_number}</span> &bull; {ord.table_label} &bull;{' '}
                        <span className="text-xs font-semibold text-[#57534E]">
                          {ord.payment_mode === 'upi_qr' ? 'UPI QR' : 'Counter'}
                        </span>
                        <div className="text-xs text-[#57534E]">
                          {ord.items_json.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="num font-bold">{formatRupees(ord.subtotal_paise)}</div>
                        <div className="text-xs font-semibold capitalize text-[#166534]">{ord.order_status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* TAB 2: MENU & AVAILABILITY */}
          {activeTab === 'menu' && data && (
            <section className="space-y-5">
              <form onSubmit={addMenuItem} className="space-y-3 rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                <h2 className="font-display text-lg font-semibold">Add Menu Item</h2>
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <input
                    required
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    placeholder="Dish or drink name"
                    className="min-h-[44px] rounded-xl border border-[#E7E0D6] px-3 text-base sm:col-span-2"
                  />
                  <input
                    required
                    value={newItemCat}
                    onChange={(e) => setNewItemCat(e.target.value)}
                    placeholder="Category"
                    className="min-h-[44px] rounded-xl border border-[#E7E0D6] px-3 text-base"
                  />
                  <input
                    required
                    type="number"
                    min="0"
                    step="1"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    placeholder="Price (₹)"
                    className="num min-h-[44px] rounded-xl border border-[#E7E0D6] px-3 text-base"
                  />
                </div>

                <div className="grid gap-2.5 sm:grid-cols-4">
                  <input
                    value={newItemDesc}
                    onChange={(e) => setNewItemDesc(e.target.value)}
                    placeholder="Short description (e.g. Roasted Arabica with house cream)"
                    className="min-h-[44px] rounded-xl border border-[#E7E0D6] px-3 text-base sm:col-span-2"
                  />
                  <select
                    value={newItemFlag}
                    onChange={(e) => setNewItemFlag(e.target.value as 'veg' | 'non_veg' | 'egg')}
                    aria-label="Dietary type"
                    className="min-h-[44px] rounded-xl border border-[#E7E0D6] px-3 text-sm"
                  >
                    <option value="veg">Pure Veg</option>
                    <option value="egg">Egg</option>
                    <option value="non_veg">Non-Veg</option>
                  </select>
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EDE3]">
                    <Camera className="h-4 w-4 text-[#9A5B13]" aria-hidden="true" />
                    {newItemImage ? 'Photo Ready' : 'Upload Dish Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          setNewItemImage(await compressImageToDataUrl(file, 480, 0.8));
                        } catch {
                          notify('Could not process photo');
                        }
                      }}
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#1C1917] px-6 text-xs font-bold text-white hover:bg-[#9A5B13]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Item to Menu
                </button>
              </form>

              <div className="rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold">Pricing, Description &amp; Availability</h2>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E]" aria-hidden="true" />
                    <input
                      type="search"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Search menu..."
                      aria-label="Search owner menu"
                      className="min-h-[44px] rounded-xl border border-[#E7E0D6] pl-9 pr-3 text-base"
                    />
                  </div>
                </div>

                <div className="divide-y divide-[#F3EDE3]">
                  {filteredMenu.map((item) => {
                    const thumbSrc = item.image_url || getDishImage(item.category, item.name);
                    const isEditingDesc = editingDescId === item.id;
                    return (
                      <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                        <div className="flex min-w-[240px] flex-1 items-start gap-3">
                          <label className="group relative shrink-0 cursor-pointer" title="Change dish photo">
                            <img
                              src={thumbSrc}
                              alt={item.name}
                              className="h-14 w-14 rounded-xl border border-[#E7E0D6] object-cover"
                            />
                            <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 opacity-0 transition group-hover:opacity-100">
                              <Camera className="h-4 w-4 text-white" aria-hidden="true" />
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => void handleMenuItemPhotoChange(item, e.target.files?.[0])}
                            />
                          </label>

                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-[#1C1917]">{item.name}</div>
                            <div className="text-xs text-[#57534E]">{item.category}</div>

                            {isEditingDesc ? (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                <input
                                  type="text"
                                  value={editingDescVal}
                                  onChange={(e) => setEditingDescVal(e.target.value)}
                                  placeholder="Enter item description"
                                  className="min-h-[38px] flex-1 rounded-lg border border-[#E7E0D6] px-2.5 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => void saveDescription(item)}
                                  className="min-h-[38px] rounded-lg bg-[#1C1917] px-3 text-xs font-bold text-white"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingDescId(null)}
                                  className="min-h-[38px] rounded-lg border border-[#E7E0D6] px-2.5 text-xs font-semibold"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="mt-1 flex items-center gap-2 text-xs text-[#57534E]">
                                <span className="truncate">{item.description || 'No description'}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingDescId(item.id);
                                    setEditingDescVal(item.description || '');
                                  }}
                                  className="shrink-0 font-semibold text-[#9A5B13] hover:underline"
                                >
                                  Edit
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <label className="text-xs font-semibold text-[#57534E]">
                            ₹
                            <input
                              type="number"
                              defaultValue={item.price_paise / 100}
                              onBlur={(e) => {
                                if (Number(e.target.value) * 100 !== item.price_paise) {
                                  void updatePrice(item, e.target.value);
                                }
                              }}
                              aria-label={`Price in rupees for ${item.name}`}
                              className="num ml-1 min-h-[44px] w-20 rounded-xl border border-[#E7E0D6] px-2.5 text-base font-bold text-[#1C1917]"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => void toggleStock(item)}
                            className={`min-h-[44px] min-w-[104px] rounded-full border-[1.5px] px-3 text-xs font-bold ${
                              item.is_available
                                ? 'border-[#22C55E] bg-[#DCFCE7] text-[#166534]'
                                : 'border-[#EF4444] bg-[#FEE2E2] text-[#991B1B]'
                            }`}
                          >
                            {item.is_available ? 'In Stock' : 'Sold Out'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* TAB 3: TABLE QR STUDIO */}
          {activeTab === 'qrs' && data && (
            <section className="space-y-5">
              <form onSubmit={addTable} className="flex flex-wrap gap-2 rounded-[22px] border border-[#E7E0D6] bg-white p-4">
                <input
                  required
                  value={newTableLabel}
                  onChange={(e) => setNewTableLabel(e.target.value)}
                  placeholder="New table label (e.g. Table 06 or Terrace 01)"
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E7E0D6] px-3.5 text-base"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1C1917] px-5 text-sm font-bold text-white hover:bg-[#9A5B13]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Table QR
                </button>
              </form>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {data.tables.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-[22px] border border-[#1C1917] bg-white p-5 text-center shadow-xs"
                  >
                    <div className="font-script text-xl text-[#9A5B13]">Table Ordering Pass</div>
                    <div className="font-display mt-0.5 text-2xl font-semibold uppercase tracking-tight text-[#1C1917]">
                      {data.tenant.name}
                    </div>
                    <span className="num mt-2 inline-block rounded-full bg-[#1C1917] px-4 py-1 text-xs font-semibold text-[#FAF7F2]">
                      {t.table_label}
                    </span>

                    {qrPreviews[t.id] && (
                      <img
                        src={qrPreviews[t.id]}
                        alt={`QR code for ${t.table_label}`}
                        className="mx-auto my-3.5 h-36 w-36 rounded-xl border border-[#E7E0D6] p-1.5"
                      />
                    )}
                    <div className="mb-3 text-xs text-[#57534E]">Scan &bull; Order &bull; Pay UPI or Counter</div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/m/${t.table_token}`}
                        target="_blank"
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-full border border-[#E7E0D6] px-3 text-xs font-semibold hover:bg-[#FAF7F2]"
                      >
                        Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => void rotateTableQr(t)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-full border border-[#E7E0D6] px-3 text-xs font-semibold hover:bg-[#FAF7F2]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Rotate
                      </button>
                      <Link
                        href={`/admin/print/${t.id}`}
                        target="_blank"
                        className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-full bg-[#1C1917] px-3.5 text-xs font-semibold text-white hover:bg-[#9A5B13]"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        Print
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TAB 4: CAFE PROFILE & SITE */}
          {activeTab === 'profile' && data && (
            <form onSubmit={saveProfileAndBilling} className="space-y-4 rounded-[22px] border border-[#E7E0D6] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold">Cafe Profile &amp; Static Website</h2>
                <Link
                  href="/"
                  target="_blank"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-4 text-xs font-bold text-[#1C1917] hover:border-[#9A5B13]"
                >
                  View Live Website <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <label className="text-xs font-semibold text-[#57534E]">
                  Cafe Name
                  <input
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E]">
                  Opening Hours
                  <input
                    value={profileForm.hours}
                    onChange={(e) => setProfileForm({ ...profileForm, hours: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E] sm:col-span-2">
                  Tagline / Story
                  <input
                    value={profileForm.tagline}
                    onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E] sm:col-span-2">
                  Address
                  <input
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E]">
                  Google Maps URL
                  <input
                    value={profileForm.googleMapsUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, googleMapsUrl: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E]">
                  Google Rating (e.g. 4.6)
                  <input
                    value={profileForm.googleRating}
                    onChange={(e) => setProfileForm({ ...profileForm, googleRating: e.target.value })}
                    className="num mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E]">
                  Google Reviews URL
                  <input
                    value={profileForm.googleReviewsUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, googleReviewsUrl: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E]">
                  Existing Website URL (Optional)
                  <input
                    value={profileForm.externalWebsiteUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, externalWebsiteUrl: e.target.value })}
                    placeholder="Leave blank to use built-in site"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
              </div>

              {/* Logo & Cover Image Uploads */}
              <div className="grid gap-4 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 sm:grid-cols-2">
                <div>
                  <div className="text-xs font-semibold text-[#57534E]">Cafe Logo</div>
                  <div className="mt-2 flex items-center gap-3">
                    {profileForm.logoUrl && (
                      <img
                        src={profileForm.logoUrl}
                        alt="Cafe logo preview"
                        className="h-12 w-12 rounded-full border border-[#E7E0D6] object-cover"
                      />
                    )}
                    <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-[#E7E0D6] bg-white px-4 text-xs font-bold">
                      <Upload className="h-3.5 w-3.5 text-[#9A5B13]" aria-hidden="true" />
                      Upload Logo
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setProfileForm({
                            ...profileForm,
                            logoUrl: await compressImageToDataUrl(file, 300, 0.85),
                          });
                        }}
                      />
                    </label>
                    {profileForm.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setProfileForm({ ...profileForm, logoUrl: '' })}
                        className="text-xs font-semibold text-[#991B1B] hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#57534E]">Hero Cover Photo</div>
                  <div className="mt-2 flex items-center gap-3">
                    <img
                      src={profileForm.coverUrl || '/images/hero-cafe.jpg'}
                      alt="Cover preview"
                      className="h-12 w-20 rounded-xl border border-[#E7E0D6] object-cover"
                    />
                    <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-[#E7E0D6] bg-white px-4 text-xs font-bold">
                      <Upload className="h-3.5 w-3.5 text-[#9A5B13]" aria-hidden="true" />
                      Upload Cover
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setProfileForm({
                            ...profileForm,
                            coverUrl: await compressImageToDataUrl(file, 960, 0.8),
                          });
                        }}
                      />
                    </label>
                    {profileForm.coverUrl && (
                      <button
                        type="button"
                        onClick={() => setProfileForm({ ...profileForm, coverUrl: '' })}
                        className="text-xs font-semibold text-[#991B1B] hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <button type="submit" className="min-h-[46px] rounded-full bg-[#1C1917] px-6 text-sm font-bold text-white hover:bg-[#9A5B13]">
                Save Cafe Profile
              </button>
            </form>
          )}

          {/* TAB 5: UPI & STAFF PINS */}
          {activeTab === 'billing' && data && (
            <form onSubmit={saveProfileAndBilling} className="space-y-5 rounded-[22px] border border-[#E7E0D6] bg-white p-6">
              <h2 className="font-display text-xl font-semibold">Billing Details (UPI QR) &amp; Staff PIN</h2>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <label className="text-xs font-semibold text-[#57534E]">
                  Cafe UPI ID (VPA)
                  <input
                    value={profileForm.upiVpa}
                    onChange={(e) => setProfileForm({ ...profileForm, upiVpa: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E]">
                  Merchant Display Name
                  <input
                    value={profileForm.upiMerchantName}
                    onChange={(e) => setProfileForm({ ...profileForm, upiMerchantName: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#57534E] sm:col-span-2">
                  Update Kitchen Staff PIN ({data.staffPins[0]?.label ?? 'Kitchen Display'} &bull; 4-8 digits)
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={profileForm.newStaffPin}
                    onChange={(e) => setProfileForm({ ...profileForm, newStaffPin: e.target.value })}
                    placeholder="Leave blank to keep current PIN"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] px-3 text-base text-[#1C1917]"
                  />
                </label>
              </div>

              {/* Static Cafe Payment QR Upload */}
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                <div className="text-xs font-semibold text-[#57534E]">
                  Static Cafe Payment QR Image (Optional fallback if VPA deep link is not used)
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  {profileForm.staticQrDataUrl && (
                    <img
                      src={profileForm.staticQrDataUrl}
                      alt="Uploaded static UPI QR"
                      className="h-24 w-24 rounded-xl border border-[#E7E0D6] bg-white p-1 object-contain"
                    />
                  )}
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#E7E0D6] bg-white px-4 text-xs font-bold">
                    <Upload className="h-4 w-4 text-[#9A5B13]" aria-hidden="true" />
                    {profileForm.staticQrDataUrl ? 'Replace Static QR' : 'Upload Static UPI QR'}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setProfileForm({
                          ...profileForm,
                          staticQrDataUrl: await compressImageToDataUrl(file, 480, 0.85),
                        });
                      }}
                    />
                  </label>
                  {profileForm.staticQrDataUrl && (
                    <button
                      type="button"
                      onClick={() => setProfileForm({ ...profileForm, staticQrDataUrl: '' })}
                      className="text-xs font-semibold text-[#991B1B] hover:underline"
                    >
                      Remove Static QR
                    </button>
                  )}
                </div>
              </div>

              {/* Payment Options (At least 1 required) */}
              <div className="space-y-2">
                <div className="flex flex-wrap gap-5">
                  <label className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={profileForm.allowUpiPay}
                      onChange={(e) => {
                        if (!e.target.checked && !profileForm.allowCounterPay) {
                          notify('At least one payment option must remain enabled');
                          return;
                        }
                        setProfileForm({ ...profileForm, allowUpiPay: e.target.checked });
                      }}
                      className="h-5 w-5"
                    />
                    Enable Cafe UPI QR Payment
                  </label>
                  <label className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={profileForm.allowCounterPay}
                      onChange={(e) => {
                        if (!e.target.checked && !profileForm.allowUpiPay) {
                          notify('At least one payment option must remain enabled');
                          return;
                        }
                        setProfileForm({ ...profileForm, allowCounterPay: e.target.checked });
                      }}
                      className="h-5 w-5"
                    />
                    Enable Pay at Counter
                  </label>
                </div>
                {!profileForm.allowUpiPay && !profileForm.allowCounterPay && (
                  <p className="text-xs font-bold text-[#991B1B]">
                    At least one payment method must be enabled.
                  </p>
                )}
              </div>

              <button type="submit" className="min-h-[46px] rounded-full bg-[#1C1917] px-6 text-sm font-bold text-white hover:bg-[#9A5B13]">
                Save Billing &amp; PIN Settings
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
