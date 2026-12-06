import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';

async function requirePremiumOwner(tenantId: string): Promise<boolean> {
  const rows = await query<{ plan_tier: string }>('SELECT plan_tier FROM tenants WHERE id = $1', [
    tenantId,
  ]);
  return rows[0]?.plan_tier === 'premium';
}

const CRM_CUSTOMER_COLUMNS = `
  id, name, phone, visit_count, total_spend_paise, custom_fields, attachments,
  consent_cafe_offers, consent_notice_version, consent_source, consent_recorded_at,
  consent_withdrawn_at, last_visited_at
`;

export async function GET() {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!(await requirePremiumOwner(session.tenantId))) {
    return NextResponse.json(
      { error: 'CRM is a Premium feature. Switch to Premium plan to access guest CRM.' },
      { status: 403 }
    );
  }

  const [customers, campaigns] = await Promise.all([
    query(
      `SELECT ${CRM_CUSTOMER_COLUMNS}
       FROM customers
       WHERE tenant_id = $1
       ORDER BY last_visited_at DESC
       LIMIT 250`,
      [session.tenantId]
    ),
    query(
      `SELECT id, title, template_name, offer_message, attachment_url, sent_count, failed_count, created_at
       FROM crm_campaigns
       WHERE tenant_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [session.tenantId]
    ),
  ]);

  return NextResponse.json({ customers, campaigns });
}

export async function POST(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!(await requirePremiumOwner(session.tenantId))) {
    return NextResponse.json({ error: 'CRM requires Premium plan.' }, { status: 403 });
  }

  const body = (await req.json()) as {
    name?: string;
    phone?: string;
    customFields?: Record<string, string>;
    attachments?: Array<{ name: string; url: string }>;
    consentCafeOffers?: boolean;
  };

  const phone = (body.phone || '').replace(/[^\d+]/g, '').trim().slice(0, 24);
  const name = (body.name || '').trim().slice(0, 128);
  if (phone.length < 7) {
    return NextResponse.json({ error: 'Valid phone number is required' }, { status: 400 });
  }

  const customFields =
    body.customFields && typeof body.customFields === 'object' ? body.customFields : {};
  const attachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 5) : [];
  const consentCafe = Boolean(body.consentCafeOffers);

  const rows = await query(
    `INSERT INTO customers (
       tenant_id, name, phone, visit_count, total_spend_paise, custom_fields, attachments,
       consent_cafe_offers, consent_notice_version, consent_source, consent_recorded_at, consent_withdrawn_at
     ) VALUES ($1,$2,$3,1,0,$4::jsonb,$5::jsonb,$6,
       CASE WHEN $6 THEN 'owner-crm-v1' ELSE '' END,
       'owner_manual',
       CASE WHEN $6 THEN NOW() ELSE NULL END,
       NULL
     )
     ON CONFLICT (tenant_id, phone) DO UPDATE SET
       name = COALESCE(NULLIF(EXCLUDED.name,''), customers.name),
       custom_fields = customers.custom_fields || EXCLUDED.custom_fields,
       attachments = EXCLUDED.attachments,
       consent_cafe_offers = EXCLUDED.consent_cafe_offers,
       consent_notice_version = CASE WHEN EXCLUDED.consent_cafe_offers THEN 'owner-crm-v1' ELSE customers.consent_notice_version END,
       consent_recorded_at = CASE
         WHEN EXCLUDED.consent_cafe_offers THEN COALESCE(customers.consent_recorded_at, NOW())
         ELSE customers.consent_recorded_at
       END,
       consent_withdrawn_at = CASE WHEN NOT EXCLUDED.consent_cafe_offers THEN NOW() ELSE NULL END,
       last_visited_at = NOW()
     RETURNING ${CRM_CUSTOMER_COLUMNS}`,
    [
      session.tenantId,
      name,
      phone,
      JSON.stringify(customFields),
      JSON.stringify(attachments),
      consentCafe,
    ]
  );

  return NextResponse.json({ customer: rows[0] }, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!(await requirePremiumOwner(session.tenantId))) {
    return NextResponse.json({ error: 'CRM requires Premium plan.' }, { status: 403 });
  }

  const body = (await req.json()) as {
    id?: string;
    name?: string;
    customFields?: Record<string, string>;
    attachments?: Array<{ name: string; url: string }>;
    consentCafeOffers?: boolean;
  };

  if (!body.id) {
    return NextResponse.json({ error: 'Customer ID is required' }, { status: 400 });
  }

  const updates: string[] = [];
  const params: unknown[] = [body.id, session.tenantId];

  if (typeof body.name === 'string') {
    params.push(body.name.trim().slice(0, 128));
    updates.push(`name = $${params.length}`);
  }
  if (body.customFields && typeof body.customFields === 'object') {
    params.push(JSON.stringify(body.customFields));
    updates.push(`custom_fields = $${params.length}::jsonb`);
  }
  if (Array.isArray(body.attachments)) {
    params.push(JSON.stringify(body.attachments.slice(0, 5)));
    updates.push(`attachments = $${params.length}::jsonb`);
  }
  if (typeof body.consentCafeOffers === 'boolean') {
    params.push(body.consentCafeOffers);
    updates.push(`consent_cafe_offers = $${params.length}`);
    updates.push(
      body.consentCafeOffers
        ? `consent_recorded_at = COALESCE(consent_recorded_at, NOW()), consent_withdrawn_at = NULL`
        : `consent_withdrawn_at = NOW()`
    );
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: 'No updates supplied' }, { status: 400 });
  }

  const rows = await query(
    `UPDATE customers SET ${updates.join(', ')}
     WHERE id = $1 AND tenant_id = $2
     RETURNING ${CRM_CUSTOMER_COLUMNS}`,
    params
  );

  if (!rows[0]) {
    return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  }
  return NextResponse.json({ customer: rows[0] });
}
