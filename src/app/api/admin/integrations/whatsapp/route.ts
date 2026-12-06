import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { decryptSecret, encryptSecret } from '@/lib/crypto';

const META_API_VERSION = 'v19.0';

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
      { error: 'WhatsApp CRM automation requires the Premium plan.' },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    action?: 'connect_manual' | 'send_campaign' | 'disconnect';
    phoneNumberId?: string;
    wabaId?: string;
    accessToken?: string;
    title?: string;
    templateName?: string;
    languageCode?: string;
    offerMessage?: string;
    attachmentUrl?: string;
  };

  if (body.action === 'disconnect') {
    await query(
      `UPDATE tenant_integrations SET is_active = FALSE, updated_at = NOW()
       WHERE tenant_id = $1 AND provider = 'meta_cloud_api'`,
      [session.tenantId]
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'send_campaign') {
    const title = (body.title || '').trim().slice(0, 160);
    const templateName = (body.templateName || '').trim().slice(0, 128);
    const offerMessage = (body.offerMessage || '').trim().slice(0, 1000);
    const attachmentUrl = (body.attachmentUrl || '').trim().slice(0, 500);
    const languageCode = (body.languageCode || 'en').trim();

    if (!title || !templateName) {
      return NextResponse.json(
        { error: 'Campaign title and approved Meta template name are required' },
        { status: 400 }
      );
    }

    const intRows = await query<{
      encrypted_access_token: string;
      meta: { phone_number_id?: string };
    }>(
      `SELECT encrypted_access_token, meta
       FROM tenant_integrations
       WHERE tenant_id = $1 AND provider = 'meta_cloud_api' AND is_active = TRUE`,
      [session.tenantId]
    );
    const conn = intRows[0];
    if (!conn || !conn.encrypted_access_token || !conn.meta?.phone_number_id) {
      return NextResponse.json(
        { error: 'Connect & verify your Meta WhatsApp Cloud API credentials first.' },
        { status: 400 }
      );
    }

    const accessToken = decryptSecret(conn.encrypted_access_token);
    const phoneNumberId = conn.meta.phone_number_id;

    // Enforce explicit un-withdrawn consent (DPDP / Flowdesk DPO rule)
    const eligible = await query<{ id: string; name: string; phone: string }>(
      `SELECT id, name, phone FROM customers
       WHERE tenant_id = $1 AND consent_cafe_offers = TRUE AND consent_withdrawn_at IS NULL`,
      [session.tenantId]
    );

    let sentCount = 0;
    let failedCount = 0;

    for (const guest of eligible) {
      const to = guest.phone.replace(/\+/g, '').replace(/\s+/g, '');
      const normalizedTo = to.length === 10 ? `91${to}` : to;
      try {
        const res = await fetch(
          `https://graph.facebook.com/${META_API_VERSION}/${phoneNumberId}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: normalizedTo,
              type: 'template',
              template: {
                name: templateName,
                language: { code: languageCode },
                components: offerMessage
                  ? [{ type: 'body', parameters: [{ type: 'text', text: offerMessage }] }]
                  : [],
              },
            }),
          }
        );
        if (res.ok) sentCount += 1;
        else failedCount += 1;
      } catch {
        failedCount += 1;
      }
    }

    const saved = await query(
      `INSERT INTO crm_campaigns (tenant_id, title, template_name, offer_message, attachment_url, sent_count, failed_count)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [session.tenantId, title, templateName, offerMessage, attachmentUrl, sentCount, failedCount]
    );

    return NextResponse.json({
      ok: true,
      eligibleCount: eligible.length,
      sentCount,
      failedCount,
      campaign: saved[0],
    });
  }

  // Default action: verify & save Meta Cloud API credentials (Flowdesk manual verification pattern)
  const cleanPhoneId = (body.phoneNumberId || '').trim();
  const cleanToken = (body.accessToken || '').trim();
  const cleanWabaId = (body.wabaId || cleanPhoneId).trim();

  if (!cleanPhoneId || !cleanToken) {
    return NextResponse.json(
      { error: 'WhatsApp Phone Number ID and Meta Access Token are required' },
      { status: 400 }
    );
  }

  const verifyUrl = `https://graph.facebook.com/${META_API_VERSION}/${encodeURIComponent(
    cleanPhoneId
  )}?fields=id,display_phone_number,verified_name,quality_rating`;

  const metaRes = await fetch(verifyUrl, {
    headers: { Authorization: `Bearer ${cleanToken}` },
  });
  const metaData = (await metaRes.json()) as {
    verified_name?: string;
    display_phone_number?: string;
    quality_rating?: string;
    error?: { message?: string };
  };

  if (!metaRes.ok) {
    return NextResponse.json(
      { error: `Meta verification failed: ${metaData.error?.message || 'Rejected credentials'}` },
      { status: 400 }
    );
  }

  const encrypted = encryptSecret(cleanToken);
  const label = metaData.verified_name || metaData.display_phone_number || cleanPhoneId;

  await query(
    `INSERT INTO tenant_integrations (
       tenant_id, provider, external_account_id, external_label, encrypted_access_token, meta, is_active, updated_at
     ) VALUES ($1, 'meta_cloud_api', $2, $3, $4, $5::jsonb, TRUE, NOW())
     ON CONFLICT (tenant_id, provider) DO UPDATE SET
       external_account_id = EXCLUDED.external_account_id,
       external_label = EXCLUDED.external_label,
       encrypted_access_token = EXCLUDED.encrypted_access_token,
       meta = EXCLUDED.meta,
       is_active = TRUE,
       updated_at = NOW()`,
    [
      session.tenantId,
      cleanWabaId,
      label,
      encrypted,
      JSON.stringify({
        waba_id: cleanWabaId,
        phone_number_id: cleanPhoneId,
        display_phone_number: metaData.display_phone_number ?? '',
        verified_name: metaData.verified_name ?? '',
        quality_rating: metaData.quality_rating ?? '',
      }),
    ]
  );

  return NextResponse.json({
    ok: true,
    verifiedName: metaData.verified_name ?? '',
    displayPhoneNumber: metaData.display_phone_number ?? '',
  });
}
