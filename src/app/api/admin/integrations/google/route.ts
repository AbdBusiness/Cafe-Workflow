import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';

export async function POST(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const tenantRows = await query<{ plan_tier: string }>('SELECT plan_tier FROM tenants WHERE id = $1', [
    session.tenantId,
  ]);
  if (tenantRows[0]?.plan_tier !== 'premium') {
    return NextResponse.json(
      { error: 'Google Business Profile connection is available on the Premium plan.' },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    placeId?: string;
    businessTitle?: string;
    googleReviewsUrl?: string;
    googleRating?: string;
  };

  const placeId = (body.placeId || '').trim().slice(0, 128);
  const businessTitle = (body.businessTitle || '').trim().slice(0, 160);
  const directWriteUrl = placeId
    ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`
    : (body.googleReviewsUrl || '').trim().slice(0, 500);
  const rating = (body.googleRating || '').trim().slice(0, 16);

  await query(
    `UPDATE tenants
     SET gmb_place_id = $1,
         google_reviews_url = COALESCE(NULLIF($2, ''), google_reviews_url),
         google_rating = COALESCE(NULLIF($3, ''), google_rating)
     WHERE id = $4`,
    [placeId, directWriteUrl, rating, session.tenantId]
  );

  await query(
    `INSERT INTO tenant_integrations (
       tenant_id, provider, external_account_id, external_label, encrypted_access_token, meta, is_active, updated_at
     ) VALUES ($1, 'google_business', $2, $3, '', $4::jsonb, TRUE, NOW())
     ON CONFLICT (tenant_id, provider) DO UPDATE SET
       external_account_id = EXCLUDED.external_account_id,
       external_label = EXCLUDED.external_label,
       meta = EXCLUDED.meta,
       is_active = TRUE,
       updated_at = NOW()`,
    [
      session.tenantId,
      placeId,
      businessTitle || 'Google Business Profile',
      JSON.stringify({ place_id: placeId, write_review_url: directWriteUrl }),
    ]
  );

  return NextResponse.json({ ok: true, placeId, writeReviewUrl: directWriteUrl });
}
