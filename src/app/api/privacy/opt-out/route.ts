import { NextResponse } from 'next/server';
import { withTransaction } from '@/lib/db';

interface PrivacyRequestBody {
  phone?: string;
  action?: 'withdraw_cafe' | 'withdraw_platform' | 'withdraw_all' | 'delete_profile';
}

function normalizePhoneCandidates(raw: string): string[] {
  const cleaned = raw.replace(/[^\d+]/g, '').trim();
  const digitsOnly = cleaned.replace(/\D/g, '');
  const last10 = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : digitsOnly;
  return Array.from(
    new Set([cleaned, digitsOnly, last10, `+91${last10}`, `91${last10}`].filter((v) => v.length >= 7))
  );
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as PrivacyRequestBody;
    const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const action = body.action;

    if (!rawPhone || rawPhone.replace(/\D/g, '').length < 7) {
      return NextResponse.json({ error: 'Enter a valid phone number (minimum 7 digits).' }, { status: 400 });
    }
    if (!action || !['withdraw_cafe', 'withdraw_platform', 'withdraw_all', 'delete_profile'].includes(action)) {
      return NextResponse.json({ error: 'Invalid privacy request action.' }, { status: 400 });
    }

    const candidates = normalizePhoneCandidates(rawPhone);

    const summary = await withTransaction(async (client) => {
      let cafeUpdated = 0;
      let platformUpdated = 0;
      let ordersAnonymized = 0;

      if (action === 'withdraw_cafe' || action === 'withdraw_all') {
        const res = await client.query(
          `UPDATE customers
           SET consent_cafe_offers = FALSE, consent_withdrawn_at = NOW()
           WHERE phone = ANY($1::text[])`,
          [candidates]
        );
        cafeUpdated = res.rowCount ?? 0;
      }

      if (action === 'withdraw_platform' || action === 'withdraw_all') {
        const res = await client.query(
          `UPDATE platform_dine_club_consents
           SET consent_granted = FALSE, consent_withdrawn_at = NOW(), updated_at = NOW()
           WHERE phone = ANY($1::text[])`,
          [candidates]
        );
        platformUpdated = res.rowCount ?? 0;
      }

      if (action === 'delete_profile') {
        const resCust = await client.query(
          `DELETE FROM customers WHERE phone = ANY($1::text[])`,
          [candidates]
        );
        cafeUpdated = resCust.rowCount ?? 0;

        const resPlat = await client.query(
          `DELETE FROM platform_dine_club_consents WHERE phone = ANY($1::text[])`,
          [candidates]
        );
        platformUpdated = resPlat.rowCount ?? 0;

        // Clear personal contact identifiers from order records while retaining accounting totals
        const resOrd = await client.query(
          `UPDATE orders
           SET guest_name = '', guest_phone = ''
           WHERE guest_phone = ANY($1::text[])`,
          [candidates]
        );
        ordersAnonymized = resOrd.rowCount ?? 0;
      }

      return { cafeUpdated, platformUpdated, ordersAnonymized };
    });

    return NextResponse.json({
      ok: true,
      action,
      ...summary,
      message:
        action === 'delete_profile'
          ? 'Your profile and contact details have been erased cleanly.'
          : 'Your promotional communication preference has been updated cleanly.',
    });
  } catch {
    return NextResponse.json({ error: 'Unable to process privacy request.' }, { status: 500 });
  }
}
