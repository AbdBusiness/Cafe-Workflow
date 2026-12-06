'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Star,
  Upload,
  Users,
} from 'lucide-react';
import { formatRupees } from '@/lib/pricing';
import { getDishImage } from '@/lib/dishImages';
import { compressImageToDataUrl } from '@/lib/imageUpload';
import type { MenuItemRow, PlanTier, TableRow, TenantProfile, ThemePreset } from '@/lib/tenant';
import type { OrderPaymentMode, OrderPaymentStatus, TableOccupancyRow } from '@/lib/orders';

type TimeRange = 'today' | '7d' | 'mtd' | 'qtd' | 'ytd';
type PaymentFilter = 'all' | 'upi_qr' | 'cash' | 'credit_card';

interface OrderLedgerRow {
  id: string;
  table_session_id: string | null;
  order_number: number;
  table_label: string;
  guest_name: string;
  guest_phone: string;
  subtotal_paise: number;
  payment_mode: OrderPaymentMode;
  payment_status: OrderPaymentStatus;
  card_last4: string;
  order_status: string;
  created_at: string;
  items_json: Array<{ name: string; quantity: number }>;
}

interface CrmCustomerRow {
  id: string;
  name: string;
  phone: string;
  visit_count: number;
  total_spend_paise: number;
  custom_fields: Record<string, string>;
  attachments: Array<{ name: string; url: string }>;
  consent_cafe_offers: boolean;
  consent_withdrawn_at?: string | null;
  last_visited_at: string;
}

interface CrmCampaignRow {
  id: string;
  title: string;
  template_name: string;
  offer_message: string;
  attachment_url: string;
  sent_count: number;
  failed_count: number;
  created_at: string;
}

interface TenantIntegrationRow {
  provider: 'meta_cloud_api' | 'google_business';
  external_account_id: string;
  external_label: string;
  meta: Record<string, unknown>;
  is_active: boolean;
  updated_at: string;
}

interface OverviewData {
  tenant: TenantProfile;
  menu: MenuItemRow[];
  tables: TableRow[];
  tableOccupancy: TableOccupancyRow[];
  staffPins: Array<{ id: string; label: string; is_active: boolean }>;
  recentOrders: OrderLedgerRow[];
  crmStats: {
    totalCustomers: number;
    optedInCafe: number;
  };
  integrations: TenantIntegrationRow[];
  summary: {
    totalOrders: number;
    totalPaise: number;
    upiPaise: number;
    cashPaise: number;
    cardPaise: number;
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
  const [activeTab, setActiveTab] = useState<'ledger' | 'menu' | 'qrs' | 'crm' | 'profile' | 'billing'>('ledger');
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

  // CRM, WhatsApp & GMB state (Premium)
  const [crmCustomers, setCrmCustomers] = useState<CrmCustomerRow[]>([]);
  const [crmCampaigns, setCrmCampaigns] = useState<CrmCampaignRow[]>([]);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerConsent, setNewCustomerConsent] = useState(true);
  const [newCustomerFieldVal, setNewCustomerFieldVal] = useState<Record<string, string>>({});
  const [newCustomFieldName, setNewCustomFieldName] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [waWabaId, setWaWabaId] = useState('');
  const [waToken, setWaToken] = useState('');
  const [campTitle, setCampTitle] = useState('');
  const [campTemplate, setCampTemplate] = useState('');
  const [campOfferText, setCampOfferText] = useState('');
  const [campAttachmentUrl, setCampAttachmentUrl] = useState('');
  const [gmbPlaceIdInput, setGmbPlaceIdInput] = useState('');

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
    allowCashPay: true,
    allowCreditCardPay: true,
    planTier: 'premium' as PlanTier,
    themePreset: 'editorial_fudizza' as ThemePreset,
    customDomain: '',
    gmbPlaceId: '',
    crmCustomSchema: ['Birthday', 'Dietary Note'] as string[],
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
          allowCashPay: json.tenant.allow_cash_pay,
          allowCreditCardPay: json.tenant.allow_credit_card_pay,
          planTier: json.tenant.plan_tier || 'premium',
          themePreset: json.tenant.theme_preset || 'editorial_fudizza',
          customDomain: json.tenant.custom_domain || '',
          gmbPlaceId: json.tenant.gmb_place_id || '',
          crmCustomSchema: Array.isArray(json.tenant.crm_custom_schema)
            ? json.tenant.crm_custom_schema
            : ['Birthday', 'Dietary Note'],
          newStaffPin: '',
        });
        setGmbPlaceIdInput(json.tenant.gmb_place_id || '');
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

  const loadCrm = useCallback(async () => {
    const res = await fetch('/api/admin/crm', { cache: 'no-store' });
    if (!res.ok) return;
    const json = (await res.json()) as {
      customers?: CrmCustomerRow[];
      campaigns?: CrmCampaignRow[];
    };
    if (json.customers) setCrmCustomers(json.customers);
    if (json.campaigns) setCrmCampaigns(json.campaigns);
  }, []);

  const selectTab = (tab: typeof activeTab) => {
    if (tab === 'ledger' && activeTab !== 'ledger') {
      setLedgerVisit((v) => v + 1);
    }
    if (tab === 'crm' && data?.tenant.plan_tier === 'premium') {
      void loadCrm();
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
  const cashPaise = isFilterSynced ? (data?.summary.cashPaise ?? 0) : 0;
  const cardPaise = isFilterSynced ? (data?.summary.cardPaise ?? 0) : 0;
  const upiPct = totalPaise > 0 ? Math.round((upiPaise / totalPaise) * 100) : 0;
  const cashPct = totalPaise > 0 ? Math.round((cashPaise / totalPaise) * 100) : 0;
  const cardPct = totalPaise > 0 ? Math.max(0, 100 - upiPct - cashPct) : 0;

  const animatedTotalText = formatAnimatedRupees(totalPaise, ledgerProgress);
  const animatedOrders = interpolateWholeCount(totalOrders, ledgerProgress);
  const animatedUpiPct = interpolateWholeCount(upiPct, ledgerProgress);
  const animatedCashPct = interpolateWholeCount(cashPct, ledgerProgress);
  const animatedCardPct = interpolateWholeCount(cardPct, ledgerProgress);
  const animatedUpiText = formatAnimatedRupees(upiPaise, ledgerProgress);
  const animatedCashText = formatAnimatedRupees(cashPaise, ledgerProgress);
  const animatedCardText = formatAnimatedRupees(cardPaise, ledgerProgress);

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

  async function completeTableSession(tableId: string, label: string) {
    const res = await fetch(`/api/staff/tables/${tableId}/close`, { method: 'POST' });
    if (res.ok) {
      notify(`${label} marked Empty & session closed`);
      await loadOverview(true);
    }
  }

  async function updateLedgerOrder(
    orderId: string,
    patch: { paymentStatus?: OrderPaymentStatus; paymentMode?: OrderPaymentMode }
  ) {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      notify('Order payment status updated');
      await loadOverview(true);
    }
  }

  async function saveCrmCustomer(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/crm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newCustomerName,
        phone: newCustomerPhone,
        customFields: newCustomerFieldVal,
        consentCafeOffers: newCustomerConsent,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || 'Could not save customer');
      return;
    }
    setNewCustomerName('');
    setNewCustomerPhone('');
    setNewCustomerFieldVal({});
    notify('Saved customer in CRM');
    await loadCrm();
    await loadOverview(true);
  }

  async function connectWhatsAppMeta(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/integrations/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'connect_manual',
        phoneNumberId: waPhoneId,
        wabaId: waWabaId,
        accessToken: waToken,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || 'Meta verification failed');
      return;
    }
    setWaToken('');
    notify(`Connected WhatsApp (${json.verifiedName || json.displayPhoneNumber})`);
    await loadOverview(true);
  }

  async function sendWhatsAppCampaign(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/integrations/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'send_campaign',
        title: campTitle,
        templateName: campTemplate,
        offerMessage: campOfferText,
        attachmentUrl: campAttachmentUrl,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || 'Campaign failed');
      return;
    }
    setCampTitle('');
    setCampOfferText('');
    notify(`Campaign sent to ${json.sentCount}/${json.eligibleCount} opted-in guests`);
    await loadCrm();
  }

  async function connectGoogleGmb(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/integrations/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        placeId: gmbPlaceIdInput,
        businessTitle: profileForm.name,
        googleReviewsUrl: profileForm.googleReviewsUrl,
        googleRating: profileForm.googleRating,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || 'Failed to save GMB details');
      return;
    }
    notify('Google Business Profile review link verified & saved');
    await loadOverview(false);
  }

  async function saveProfileAndBilling(e: React.FormEvent) {
    e.preventDefault();
    if (!profileForm.allowUpiPay && !profileForm.allowCashPay && !profileForm.allowCreditCardPay) {
      notify('At least one payment mode (UPI QR, Cash, or Credit Card) must stay enabled');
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
    ['crm', 'CRM & WhatsApp'],
    ['profile', 'Cafe Profile & Site'],
    ['billing', 'Payments & Staff PIN'],
  ];

  const rangeOptions: Array<[TimeRange, string]> = [
    ['today', 'Today'],
    ['7d', '7 Days'],
    ['mtd', 'MTD'],
    ['qtd', 'QTD'],
    ['ytd', 'YTD'],
  ];

  const payOptions: Array<[PaymentFilter, string]> = [
    ['all', 'All'],
    ['upi_qr', 'UPI QR'],
    ['cash', 'Cash'],
    ['credit_card', 'Credit Card'],
  ];

  const isPremium = data?.tenant.plan_tier === 'premium';
  const occupancyById = new Map((data?.tableOccupancy ?? []).map((row) => [row.id, row]));
  const waIntegration = data?.integrations.find((i) => i.provider === 'meta_cloud_api');
  const gmbIntegration = data?.integrations.find((i) => i.provider === 'google_business');
  const standardLimitReached = data?.tenant.plan_tier === 'standard' && (data?.tables.length ?? 0) >= 6;

  function togglePaymentMode(field: 'allowUpiPay' | 'allowCashPay' | 'allowCreditCardPay', next: boolean) {
    const updated = { ...profileForm, [field]: next };
    if (!updated.allowUpiPay && !updated.allowCashPay && !updated.allowCreditCardPay) {
      notify('At least one payment mode (UPI QR, Cash, or Credit Card) must stay enabled');
      return;
    }
    setProfileForm({
      ...updated,
      allowCounterPay: updated.allowCashPay || updated.allowCreditCardPay,
    });
  }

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

                  {/* Animated 3-Channel Filling Split Bar (reveals strictly from left start 0% -> 100%) */}
                  <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-[#E7E0D6]">
                    <div
                      className="flex h-full w-full"
                      style={{
                        clipPath: `inset(0 ${Math.max(0, 100 - ledgerProgress * 100)}% 0 0)`,
                      }}
                    >
                      <div style={{ width: `${upiPct}%` }} className="h-full bg-[#1C1917]" />
                      <div style={{ width: `${cashPct}%` }} className="h-full bg-[#9A5B13]" />
                      <div style={{ width: `${cardPct}%` }} className="h-full bg-[#0F766E]" />
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-xs text-[#57534E]">
                    <span>
                      <strong className="num text-[#1C1917]">{animatedUpiPct}%</strong> UPI QR (
                      <span className="num font-semibold">{animatedUpiText}</span>)
                    </span>
                    <span>
                      <strong className="num text-[#9A5B13]">{animatedCashPct}%</strong> Cash (
                      <span className="num font-semibold">{animatedCashText}</span>)
                    </span>
                    <span>
                      <strong className="num text-[#0F766E]">{animatedCardPct}%</strong> Credit Card (
                      <span className="num font-semibold">{animatedCardText}</span>)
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

              {/* Live Table Occupancy Strip */}
              <div className="rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold">Live Table Occupancy</h2>
                    <p className="text-xs text-[#57534E]">
                      Guests mark a table occupied automatically when scanning its QR. Mark Empty when guests depart.
                    </p>
                  </div>
                  <span className="num rounded-full bg-[#FAF7F2] px-3 py-1 text-xs font-bold text-[#1C1917]">
                    {data.tableOccupancy.filter((t) => Boolean(t.session_id)).length} /{' '}
                    {data.tableOccupancy.length} Occupied
                  </span>
                </div>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {data.tableOccupancy.map((tbl) => {
                    const occupied = Boolean(tbl.session_id);
                    return (
                      <div
                        key={tbl.id}
                        className={`flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                          occupied ? 'border-[#F59E0B] bg-[#FFFBEB]' : 'border-[#E7E0D6] bg-[#FAF7F2]'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold text-[#1C1917]">{tbl.table_label}</div>
                          <div className="text-[11px] font-semibold text-[#57534E]">
                            {occupied
                              ? `Occupied • ${tbl.order_count} order${tbl.order_count === 1 ? '' : 's'} (${formatRupees(tbl.total_paise)})`
                              : 'Empty — ready for QR scan'}
                          </div>
                        </div>
                        {occupied ? (
                          <button
                            type="button"
                            onClick={() => void completeTableSession(tbl.id, tbl.table_label)}
                            className="min-h-[36px] shrink-0 rounded-full bg-[#1C1917] px-3 text-[11px] font-bold text-white hover:bg-[#9A5B13]"
                          >
                            Mark Empty
                          </button>
                        ) : (
                          <span className="rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[10px] font-bold text-[#166534]">
                            Empty
                          </span>
                        )}
                      </div>
                    );
                  })}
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
                  {data.recentOrders.map((ord) => {
                    const modeLabel =
                      ord.payment_mode === 'upi_qr'
                        ? 'UPI QR'
                        : ord.payment_mode === 'cash'
                        ? 'Cash'
                        : ord.payment_mode === 'credit_card'
                        ? `Card${ord.card_last4 ? ` ••${ord.card_last4}` : ''}`
                        : 'Counter';
                    const isPaid = ord.payment_status === 'verified_paid';
                    return (
                      <div key={ord.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="num font-bold">Order #{ord.order_number}</span>
                            <span>&bull; {ord.table_label}</span>
                            <span className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-semibold text-[#57534E]">
                              {modeLabel}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                isPaid
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : ord.payment_status === 'card_failed'
                                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {ord.payment_status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-[#57534E]">
                            {ord.items_json.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                            {ord.guest_name ? ` • Guest: ${ord.guest_name}` : ''}
                            {ord.guest_phone ? ` (${ord.guest_phone})` : ''}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-right">
                          {!isPaid && (
                            <button
                              type="button"
                              onClick={() => void updateLedgerOrder(ord.id, { paymentStatus: 'verified_paid' })}
                              className="min-h-[34px] rounded-full border border-[#166534] px-3 text-[11px] font-bold text-[#166534] hover:bg-[#DCFCE7]"
                            >
                              Mark Paid
                            </button>
                          )}
                          {ord.payment_mode === 'credit_card' && ord.payment_status === 'card_requested' && (
                            <button
                              type="button"
                              onClick={() => void updateLedgerOrder(ord.id, { paymentStatus: 'card_processing' })}
                              className="min-h-[34px] rounded-full border border-[#0F766E] px-3 text-[11px] font-bold text-[#0F766E] hover:bg-[#CCFBF1]"
                            >
                              Swiping
                            </button>
                          )}
                          <div>
                            <div className="num font-bold">{formatRupees(ord.subtotal_paise)}</div>
                            <div className="text-xs font-semibold capitalize text-[#166534]">{ord.order_status}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E7E0D6] bg-white px-4 py-3 text-xs">
                <span className="font-semibold text-[#57534E]">
                  Plan Table Capacity:{' '}
                  <strong className="num text-[#1C1917]">
                    {data.tables.length}
                    {data.tenant.plan_tier === 'standard' ? ' / 6 tables (Standard Plan)' : ' tables (Unlimited Premium)'}
                  </strong>
                </span>
                {standardLimitReached && (
                  <span className="rounded-full bg-[#FEF3C7] px-3 py-1 font-bold text-[#92400E]">
                    Standard limit reached — switch to Premium in Cafe Profile for unlimited tables
                  </span>
                )}
              </div>

              <form onSubmit={addTable} className="flex flex-wrap gap-2 rounded-[22px] border border-[#E7E0D6] bg-white p-4">
                <input
                  required
                  disabled={standardLimitReached}
                  value={newTableLabel}
                  onChange={(e) => setNewTableLabel(e.target.value)}
                  placeholder="New table label (e.g. Table 06 or Terrace 01)"
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E7E0D6] px-3.5 text-base disabled:bg-[#FAF7F2]"
                />
                <button
                  type="submit"
                  disabled={standardLimitReached}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1C1917] px-5 text-sm font-bold text-white hover:bg-[#9A5B13] disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Table QR
                </button>
              </form>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {data.tables.map((t) => {
                  const occ = occupancyById.get(t.id);
                  const isOccupied = Boolean(occ?.session_id);
                  return (
                    <div
                      key={t.id}
                      className="rounded-[22px] border border-[#1C1917] bg-white p-5 text-center shadow-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${
                            isOccupied ? 'bg-[#FEF3C7] text-[#92400E]' : 'bg-[#DCFCE7] text-[#166534]'
                          }`}
                        >
                          {isOccupied ? `Occupied (${occ?.order_count ?? 0})` : 'Empty'}
                        </span>
                        {isOccupied && (
                          <button
                            type="button"
                            onClick={() => void completeTableSession(t.id, t.table_label)}
                            className="text-[11px] font-bold text-[#9A5B13] hover:underline"
                          >
                            Mark Empty
                          </button>
                        )}
                      </div>

                      <div className="font-script mt-1 text-xl text-[#9A5B13]">Table Ordering Pass</div>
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
                      <div className="mb-3 text-xs text-[#57534E]">Scan &bull; Order &bull; UPI, Cash or Card</div>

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
                  );
                })}
              </div>
            </section>
          )}

          {/* TAB 4: CRM, WHATSAPP & GOOGLE BUSINESS PROFILE */}
          {activeTab === 'crm' && data && (
            <section className="space-y-5">
              {!isPremium ? (
                <div className="rounded-[22px] border border-[#F59E0B] bg-[#FFFBEB] p-6">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#92400E]">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    Premium Feature Locked
                  </div>
                  <h2 className="font-display mt-1 text-xl font-semibold text-[#1C1917]">
                    Guest CRM, Meta WhatsApp Cloud API &amp; Google Reviews Connector
                  </h2>
                  <p className="mt-2 text-sm text-[#57534E]">
                    Standard plan includes up to 6 table QRs, your cafe subdomain ({data.tenant.slug}.theabdtech.com),
                    and the signature Editorial Atelier menu theme. Switch to Premium in Cafe Profile &amp; Site to
                    unlock custom domains, all 4 menu themes, WhatsApp broadcasts, customizable guest CRM, and GMB reviews.
                  </p>
                  <button
                    type="button"
                    onClick={() => selectTab('profile')}
                    className="mt-4 min-h-[42px] rounded-full bg-[#1C1917] px-5 text-xs font-bold text-white hover:bg-[#9A5B13]"
                  >
                    Manage Plan Tier in Profile &rarr;
                  </button>
                </div>
              ) : (
                <>
                  {/* CRM Metrics */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#57534E]">
                        <Users className="h-4 w-4 text-[#9A5B13]" aria-hidden="true" />
                        Total Guest Profiles
                      </div>
                      <div className="num mt-1 text-3xl font-bold">{data.crmStats.totalCustomers}</div>
                    </div>
                    <div className="rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#57534E]">
                        <MessageSquare className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                        Active Cafe WhatsApp Opt-Ins
                      </div>
                      <div className="num mt-1 text-3xl font-bold text-[#166534]">
                        {data.crmStats.optedInCafe}
                      </div>
                    </div>
                  </div>

                  {/* Meta WhatsApp & Google Business Profile Row */}
                  <div className="grid gap-5 lg:grid-cols-2">
                    {/* Meta WhatsApp Cloud API Connector */}
                    <form onSubmit={connectWhatsAppMeta} className="space-y-3 rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-lg font-semibold">Meta WhatsApp Cloud API</h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            waIntegration?.is_active
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#FAF7F2] text-[#57534E]'
                          }`}
                        >
                          {waIntegration?.is_active
                            ? `Connected (${waIntegration.external_label || 'Meta'})`
                            : 'Not Connected'}
                        </span>
                      </div>
                      <p className="text-xs text-[#57534E]">
                        Tokens are verified live with Meta Graph API and encrypted at rest with AES-256-GCM.
                      </p>
                      <input
                        required
                        value={waPhoneId}
                        onChange={(e) => setWaPhoneId(e.target.value)}
                        placeholder="Phone Number ID (from Meta Developers)"
                        className="min-h-[42px] w-full rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                      <input
                        required
                        value={waWabaId}
                        onChange={(e) => setWaWabaId(e.target.value)}
                        placeholder="WhatsApp Business Account (WABA) ID"
                        className="min-h-[42px] w-full rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                      <input
                        required
                        type="password"
                        value={waToken}
                        onChange={(e) => setWaToken(e.target.value)}
                        placeholder="Permanent System User Access Token"
                        className="min-h-[42px] w-full rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[42px] rounded-full bg-[#1C1917] px-5 text-xs font-bold text-white hover:bg-[#9A5B13]"
                      >
                        Verify &amp; Save Meta Credentials
                      </button>
                    </form>

                    {/* Google Business Profile / GMB Connector */}
                    <form onSubmit={connectGoogleGmb} className="space-y-3 rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-lg font-semibold">Google Business Profile Reviews</h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            gmbIntegration?.is_active
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#FAF7F2] text-[#57534E]'
                          }`}
                        >
                          {gmbIntegration?.is_active ? 'Linked' : 'Configure Link'}
                        </span>
                      </div>
                      <p className="text-xs text-[#57534E]">
                        Automatically shows a 1-tap Google Review prompt to guests on their live Table Order tracker after payment.
                      </p>
                      <input
                        value={gmbPlaceIdInput}
                        onChange={(e) => setGmbPlaceIdInput(e.target.value)}
                        placeholder="Google Place ID (e.g. ChIJ...) for direct writereview link"
                        className="min-h-[42px] w-full rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                      <input
                        value={profileForm.googleReviewsUrl}
                        onChange={(e) => setProfileForm({ ...profileForm, googleReviewsUrl: e.target.value })}
                        placeholder="Or paste full Google Reviews URL"
                        className="min-h-[42px] w-full rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                      <input
                        value={profileForm.googleRating}
                        onChange={(e) => setProfileForm({ ...profileForm, googleRating: e.target.value })}
                        placeholder="Displayed Google Rating (e.g. 4.8)"
                        className="num min-h-[42px] w-full rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[42px] rounded-full bg-[#1C1917] px-5 text-xs font-bold text-white hover:bg-[#9A5B13]"
                      >
                        Save GMB Review Link
                      </button>
                    </form>
                  </div>

                  {/* Send WhatsApp Offer Broadcast */}
                  <form onSubmit={sendWhatsAppCampaign} className="space-y-3 rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-semibold">Send WhatsApp Offer Campaign</h2>
                      <span className="text-xs font-semibold text-[#166534]">
                        Strictly sent only to {data.crmStats.optedInCafe} explicitly opted-in guests
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <input
                        required
                        value={campTitle}
                        onChange={(e) => setCampTitle(e.target.value)}
                        placeholder="Campaign Title (e.g. Weekend Tasting)"
                        className="min-h-[42px] rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                      <input
                        value={campTemplate}
                        onChange={(e) => setCampTemplate(e.target.value)}
                        placeholder="Approved Meta Template Name (optional)"
                        className="min-h-[42px] rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                      <input
                        value={campAttachmentUrl}
                        onChange={(e) => setCampAttachmentUrl(e.target.value)}
                        placeholder="Poster / Voucher PDF URL (optional)"
                        className="min-h-[42px] rounded-xl border border-[#E7E0D6] px-3 text-sm"
                      />
                    </div>
                    <textarea
                      required
                      rows={2}
                      value={campOfferText}
                      onChange={(e) => setCampOfferText(e.target.value)}
                      placeholder="Write your personalized offer message..."
                      className="w-full rounded-xl border border-[#E7E0D6] p-3 text-sm"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#166534] px-5 text-xs font-bold text-white hover:bg-[#15803D]"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      Broadcast to Opted-In Guests
                    </button>

                    {crmCampaigns.length > 0 && (
                      <div className="mt-3 divide-y divide-[#F3EDE3] border-t border-[#F3EDE3] pt-2 text-xs">
                        {crmCampaigns.slice(0, 5).map((c) => (
                          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                            <div>
                              <strong className="text-[#1C1917]">{c.title}</strong> &bull; {c.offer_message}
                            </div>
                            <span className="num font-semibold text-[#57534E]">
                              {c.sent_count} sent{c.failed_count > 0 ? ` (${c.failed_count} failed)` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </form>

                  {/* Customizable Guest CRM */}
                  <div className="space-y-4 rounded-[22px] border border-[#E7E0D6] bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-semibold">Customizable Guest CRM</h2>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={newCustomFieldName}
                          onChange={(e) => setNewCustomFieldName(e.target.value)}
                          placeholder="Add custom field (e.g. Favorite Roast)"
                          className="min-h-[38px] rounded-xl border border-[#E7E0D6] px-3 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const trimmed = newCustomFieldName.trim();
                            if (!trimmed || profileForm.crmCustomSchema.includes(trimmed)) return;
                            const nextSchema = [...profileForm.crmCustomSchema, trimmed];
                            setProfileForm((p) => ({ ...p, crmCustomSchema: nextSchema }));
                            setNewCustomFieldName('');
                            await fetch('/api/admin/profile', {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ crmCustomSchema: nextSchema }),
                            });
                            notify(`Added custom CRM field: ${trimmed}`);
                          }}
                          className="min-h-[38px] rounded-full border border-[#1C1917] px-3 text-xs font-bold hover:bg-[#FAF7F2]"
                        >
                          + Add Field
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {profileForm.crmCustomSchema.map((field) => (
                        <span
                          key={field}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] px-3 py-1 text-xs font-semibold"
                        >
                          {field}
                          <button
                            type="button"
                            onClick={async () => {
                              const nextSchema = profileForm.crmCustomSchema.filter((f) => f !== field);
                              setProfileForm((p) => ({ ...p, crmCustomSchema: nextSchema }));
                              await fetch('/api/admin/profile', {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ crmCustomSchema: nextSchema }),
                              });
                            }}
                            className="text-[#991B1B] hover:underline"
                            aria-label={`Remove ${field}`}
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>

                    <form onSubmit={saveCrmCustomer} className="grid gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 sm:grid-cols-2 lg:grid-cols-3">
                      <input
                        required
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                        placeholder="Guest Name"
                        className="min-h-[42px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm"
                      />
                      <input
                        required
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        placeholder="Phone / WhatsApp (+91...)"
                        className="min-h-[42px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm"
                      />
                      {profileForm.crmCustomSchema.map((field) => (
                        <input
                          key={field}
                          value={newCustomerFieldVal[field] ?? ''}
                          onChange={(e) =>
                            setNewCustomerFieldVal((prev) => ({ ...prev, [field]: e.target.value }))
                          }
                          placeholder={field}
                          className="min-h-[42px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm"
                        />
                      ))}
                      <label className="inline-flex min-h-[42px] items-center gap-2 text-xs font-semibold sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={newCustomerConsent}
                          onChange={(e) => setNewCustomerConsent(e.target.checked)}
                          className="h-4 w-4"
                        />
                        Guest explicitly opted into Cafe WhatsApp offers
                      </label>
                      <button
                        type="submit"
                        className="min-h-[42px] rounded-full bg-[#1C1917] px-4 text-xs font-bold text-white hover:bg-[#9A5B13]"
                      >
                        Save Guest Profile
                      </button>
                    </form>

                    <div className="divide-y divide-[#F3EDE3]">
                      {crmCustomers.length === 0 && (
                        <p className="py-6 text-center text-xs text-[#57534E]">
                          No guests saved yet. Guests who enter their phone during Table Order checkout appear here automatically.
                        </p>
                      )}
                      {crmCustomers.map((cust) => (
                        <div key={cust.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                          <div>
                            <div className="text-sm font-bold text-[#1C1917]">
                              {cust.name || 'Unnamed Guest'}{' '}
                              <span className="num font-semibold text-[#57534E]">({cust.phone})</span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  cust.consent_cafe_offers && !cust.consent_withdrawn_at
                                    ? 'bg-[#DCFCE7] text-[#166534]'
                                    : 'bg-[#F3EDE3] text-[#57534E]'
                                }`}
                              >
                                {cust.consent_cafe_offers && !cust.consent_withdrawn_at
                                  ? 'WhatsApp Opted-In'
                                  : cust.consent_withdrawn_at
                                  ? 'Consent Withdrawn'
                                  : 'No Promo Consent'}
                              </span>
                              {Object.entries(cust.custom_fields || {})
                                .filter(([, val]) => String(val).trim().length > 0)
                                .map(([k, val]) => (
                                  <span key={k} className="rounded-full border border-[#E7E0D6] px-2 py-0.5 text-[10px]">
                                    {k}: <strong>{val}</strong>
                                  </span>
                                ))}
                            </div>
                          </div>
                          <div className="num text-right font-semibold text-[#57534E]">
                            <div className="text-sm font-bold text-[#1C1917]">{formatRupees(cust.total_spend_paise)}</div>
                            <div>{cust.visit_count} visits</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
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

              {/* Subscription Plan, Domain & Menu Theme Preset */}
              <div className="space-y-4 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#57534E]">
                    Plan Tier
                    <select
                      value={profileForm.planTier}
                      onChange={(e) => {
                        const nextTier = e.target.value as PlanTier;
                        setProfileForm((p) => ({
                          ...p,
                          planTier: nextTier,
                          themePreset: nextTier === 'standard' ? 'editorial_fudizza' : p.themePreset,
                        }));
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm font-semibold text-[#1C1917]"
                    >
                      <option value="standard">Standard (Max 6 Tables, Fixed Theme, Subdomain)</option>
                      <option value="premium">Premium (Unlimited Tables, 4 Themes, Custom Domain, CRM/WhatsApp)</option>
                    </select>
                  </label>

                  {profileForm.planTier === 'premium' ? (
                    <label className="text-xs font-semibold text-[#57534E]">
                      Custom Domain (Premium)
                      <input
                        value={profileForm.customDomain}
                        onChange={(e) => setProfileForm({ ...profileForm, customDomain: e.target.value })}
                        placeholder="e.g. order.themykonoscafe.com"
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm text-[#1C1917]"
                      />
                    </label>
                  ) : (
                    <div className="text-xs font-semibold text-[#57534E]">
                      Hosted Subdomain (Standard)
                      <div className="mt-1 flex min-h-[44px] items-center rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm font-bold text-[#1C1917]">
                        {data.tenant.slug}.theabdtech.com
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#57534E]">
                    <span>Customer Menu Theme Preset</span>
                    {profileForm.planTier === 'standard' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9A5B13]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Standard uses Editorial Atelier
                      </span>
                    )}
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {(
                      [
                        ['editorial_fudizza', 'Editorial Atelier', 'Warm cream canvas & crisp Fudizza strip'],
                        ['letterpress', 'Letterpress Broadsheet', 'Sun-parchment gazette & dish inspector'],
                        ['sensory_split', 'Split Sensory Salon', 'Split photo stage & live preview'],
                        ['tasting_slip', 'Tactile Tasting Cards', 'Modular gallery & Daylight/Evening mode'],
                      ] as Array<[ThemePreset, string, string]>
                    ).map(([presetId, title, desc]) => {
                      const active = profileForm.themePreset === presetId;
                      const locked = profileForm.planTier === 'standard' && presetId !== 'editorial_fudizza';
                      return (
                        <button
                          key={presetId}
                          type="button"
                          disabled={locked}
                          onClick={() => setProfileForm((p) => ({ ...p, themePreset: presetId }))}
                          className={`rounded-2xl border p-3 text-left transition ${
                            active
                              ? 'border-[#1C1917] bg-white ring-2 ring-[#9A5B13]'
                              : 'border-[#E7E0D6] bg-white/70 hover:bg-white'
                          } disabled:cursor-not-allowed disabled:opacity-45`}
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-[#1C1917]">
                            <span>{title}</span>
                            {active && <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />}
                          </div>
                          <p className="mt-1 text-[11px] text-[#57534E]">{desc}</p>
                        </button>
                      );
                    })}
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
              <div className="space-y-2 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                <div className="text-xs font-bold uppercase tracking-wide text-[#57534E]">
                  Enabled Guest Checkout Modes
                </div>
                <div className="flex flex-wrap gap-5">
                  {(
                    [
                      { key: 'allowUpiPay', label: 'Enable Cafe UPI QR Payment' },
                      { key: 'allowCashPay', label: 'Enable Cash at Table / Counter' },
                      { key: 'allowCreditCardPay', label: 'Enable Credit Card (Staff Card Machine)' },
                    ] as const
                  ).map(({ key, label }) => (
                    <label key={key} className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={profileForm[key]}
                        onChange={(e) => togglePaymentMode(key, e.target.checked)}
                        className="h-5 w-5"
                      />
                      {label}
                    </label>
                  ))}
                </div>
                {!profileForm.allowUpiPay && !profileForm.allowCashPay && !profileForm.allowCreditCardPay && (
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
