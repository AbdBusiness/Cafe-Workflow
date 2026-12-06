import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { hashSecret } from '@/lib/crypto';
import { PlanTier, TENANT_SELECT_COLUMNS, ThemePreset } from '@/lib/tenant';

function sanitizeImage(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/') && trimmed.length <= 400_000) return trimmed;
  if (trimmed.startsWith('/images/') || trimmed.startsWith('https://')) return trimmed.slice(0, 500);
  return '';
}

const VALID_THEMES = new Set<ThemePreset>([
  'editorial_fudizza',
  'letterpress',
  'sensory_split',
  'tasting_slip',
]);

export async function PATCH(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    name?: string;
    tagline?: string;
    address?: string;
    hours?: string;
    googleMapsUrl?: string;
    googleReviewsUrl?: string;
    googleRating?: string;
    externalWebsiteUrl?: string;
    logoUrl?: string;
    coverUrl?: string;
    upiVpa?: string;
    upiMerchantName?: string;
    staticQrDataUrl?: string;
    allowCounterPay?: boolean;
    allowUpiPay?: boolean;
    allowCashPay?: boolean;
    allowCreditCardPay?: boolean;
    planTier?: PlanTier;
    themePreset?: ThemePreset;
    customDomain?: string;
    gmbPlaceId?: string;
    crmCustomSchema?: string[];
    newStaffPin?: string;
  };

  // Ensure at least one payment mode remains active
  const currentRows = await query<{
    allow_upi_pay: boolean;
    allow_cash_pay: boolean;
    allow_credit_card_pay: boolean;
    plan_tier: PlanTier;
  }>(
    'SELECT allow_upi_pay, allow_cash_pay, allow_credit_card_pay, plan_tier FROM tenants WHERE id = $1',
    [session.tenantId]
  );
  const current = currentRows[0];
  if (current) {
    const nextUpi = body.allowUpiPay ?? current.allow_upi_pay;
    const nextCash = body.allowCashPay ?? current.allow_cash_pay;
    const nextCard = body.allowCreditCardPay ?? current.allow_credit_card_pay;
    if (!nextUpi && !nextCash && !nextCard) {
      return NextResponse.json(
        { error: 'At least one payment mode (UPI QR, Cash, or Credit Card) must stay enabled.' },
        { status: 400 }
      );
    }
  }

  if (body.newStaffPin !== undefined && body.newStaffPin.trim() !== '') {
    const pin = body.newStaffPin.trim();
    if (!/^\d{4,8}$/.test(pin)) {
      return NextResponse.json({ error: 'Staff PIN must be 4 to 8 digits' }, { status: 400 });
    }
    await query(
      'UPDATE staff_pins SET pin_hash = $1 WHERE tenant_id = $2 AND is_active = TRUE',
      [hashSecret(pin), session.tenantId]
    );
  }

  const normalized: Record<string, unknown> = { ...body };
  if (body.logoUrl !== undefined) normalized.logoUrl = sanitizeImage(body.logoUrl);
  if (body.coverUrl !== undefined) normalized.coverUrl = sanitizeImage(body.coverUrl);
  if (body.staticQrDataUrl !== undefined) normalized.staticQrDataUrl = sanitizeImage(body.staticQrDataUrl);
  if (body.allowCashPay !== undefined || body.allowCreditCardPay !== undefined) {
    const nextCash = body.allowCashPay ?? current?.allow_cash_pay ?? true;
    const nextCard = body.allowCreditCardPay ?? current?.allow_credit_card_pay ?? true;
    normalized.allowCounterPay = Boolean(nextCash || nextCard);
  }

  const targetTier: PlanTier =
    body.planTier === 'standard' || body.planTier === 'premium'
      ? body.planTier
      : (current?.plan_tier ?? 'premium');
  normalized.planTier = body.planTier ? targetTier : undefined;

  if (body.themePreset !== undefined) {
    if (!VALID_THEMES.has(body.themePreset)) {
      return NextResponse.json({ error: 'Invalid theme preset' }, { status: 400 });
    }
    normalized.themePreset = targetTier === 'standard' ? 'editorial_fudizza' : body.themePreset;
  } else if (body.planTier === 'standard') {
    normalized.themePreset = 'editorial_fudizza';
  }

  if (Array.isArray(body.crmCustomSchema)) {
    const cleaned = body.crmCustomSchema
      .map((s) => String(s).trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 12);
    normalized.crmCustomSchema = JSON.stringify(cleaned);
  } else {
    normalized.crmCustomSchema = undefined;
  }

  const fieldMap: Array<[string, string]> = [
    ['name', 'name'],
    ['tagline', 'tagline'],
    ['address', 'address'],
    ['hours', 'hours'],
    ['googleMapsUrl', 'google_maps_url'],
    ['googleReviewsUrl', 'google_reviews_url'],
    ['googleRating', 'google_rating'],
    ['externalWebsiteUrl', 'external_website_url'],
    ['logoUrl', 'logo_url'],
    ['coverUrl', 'cover_url'],
    ['upiVpa', 'upi_vpa'],
    ['upiMerchantName', 'upi_merchant_name'],
    ['staticQrDataUrl', 'static_qr_data_url'],
    ['allowCounterPay', 'allow_counter_pay'],
    ['allowUpiPay', 'allow_upi_pay'],
    ['allowCashPay', 'allow_cash_pay'],
    ['allowCreditCardPay', 'allow_credit_card_pay'],
    ['planTier', 'plan_tier'],
    ['themePreset', 'theme_preset'],
    ['customDomain', 'custom_domain'],
    ['gmbPlaceId', 'gmb_place_id'],
  ];

  const updates: string[] = [];
  const params: unknown[] = [session.tenantId];

  for (const [key, col] of fieldMap) {
    if (normalized[key] !== undefined) {
      params.push(normalized[key]);
      updates.push(`${col} = $${params.length}`);
    }
  }

  if (normalized.crmCustomSchema !== undefined) {
    params.push(normalized.crmCustomSchema);
    updates.push(`crm_custom_schema = $${params.length}::jsonb`);
  }

  if (updates.length > 0) {
    await query(`UPDATE tenants SET ${updates.join(', ')} WHERE id = $1`, params);
  }

  const rows = await query(`SELECT ${TENANT_SELECT_COLUMNS} FROM tenants WHERE id = $1`, [session.tenantId]);
  return NextResponse.json({ ok: true, tenant: rows[0] });
}
