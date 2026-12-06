import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { hashSecret } from '@/lib/crypto';

function sanitizeImage(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/') && trimmed.length <= 400_000) return trimmed;
  if (trimmed.startsWith('/images/') || trimmed.startsWith('https://')) return trimmed.slice(0, 500);
  return '';
}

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
    newStaffPin?: string;
  };

  // Prevent disabling both payment options
  if (body.allowCounterPay === false && body.allowUpiPay === false) {
    return NextResponse.json(
      { error: 'At least one payment method (UPI QR or Pay at Counter) must remain enabled.' },
      { status: 400 }
    );
  }

  if (body.newStaffPin !== undefined) {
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

  const fieldMap: Array<[keyof typeof body, string]> = [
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
  ];

  const updates: string[] = [];
  const params: unknown[] = [session.tenantId];

  for (const [key, col] of fieldMap) {
    if (normalized[key] !== undefined) {
      params.push(normalized[key]);
      updates.push(`${col} = $${params.length}`);
    }
  }

  if (updates.length > 0) {
    await query(`UPDATE tenants SET ${updates.join(', ')} WHERE id = $1`, params);
  }

  const rows = await query('SELECT * FROM tenants WHERE id = $1', [session.tenantId]);
  return NextResponse.json({ ok: true, tenant: rows[0] });
}
