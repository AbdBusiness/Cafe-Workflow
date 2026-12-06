import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { generateTableToken } from '@/lib/crypto';

const STANDARD_MAX_TABLES = 6;

export async function POST(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as { tableLabel?: string };
  const tableLabel = (body.tableLabel || '').trim().slice(0, 32);
  if (!tableLabel) {
    return NextResponse.json({ error: 'Table label is required' }, { status: 400 });
  }

  const [tenantRows, countRows] = await Promise.all([
    query<{ plan_tier: 'standard' | 'premium' }>(
      'SELECT plan_tier FROM tenants WHERE id = $1',
      [session.tenantId]
    ),
    query<{ total: string }>(
      'SELECT COUNT(*)::text AS total FROM cafe_tables WHERE tenant_id = $1 AND is_active = TRUE',
      [session.tenantId]
    ),
  ]);

  const planTier = tenantRows[0]?.plan_tier ?? 'premium';
  const activeCount = Number(countRows[0]?.total ?? 0);
  if (planTier === 'standard' && activeCount >= STANDARD_MAX_TABLES) {
    return NextResponse.json(
      {
        error: `Standard plan allows up to ${STANDARD_MAX_TABLES} active table QRs. Switch to Premium for unlimited tables.`,
      },
      { status: 403 }
    );
  }

  try {
    const rows = await query(
      `INSERT INTO cafe_tables (tenant_id, table_label, table_token, is_active)
       VALUES ($1, $2, $3, TRUE)
       RETURNING id, table_label, table_token, is_active, created_at`,
      [session.tenantId, tableLabel, generateTableToken()]
    );
    return NextResponse.json({ table: rows[0] }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Table label already exists' }, { status: 409 });
  }
}

export async function PATCH(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as { id?: string; rotate?: boolean; isActive?: boolean };
  if (!body.id) {
    return NextResponse.json({ error: 'Table ID is required' }, { status: 400 });
  }

  const updates: string[] = [];
  const params: unknown[] = [body.id, session.tenantId];

  if (body.rotate) {
    params.push(generateTableToken());
    updates.push(`table_token = $${params.length}`);
  }
  if (typeof body.isActive === 'boolean') {
    params.push(body.isActive);
    updates.push(`is_active = $${params.length}`);
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: 'No updates specified' }, { status: 400 });
  }

  const rows = await query(
    `UPDATE cafe_tables SET ${updates.join(', ')}
     WHERE id = $1 AND tenant_id = $2
     RETURNING id, table_label, table_token, is_active, created_at`,
    params
  );

  if (!rows[0]) {
    return NextResponse.json({ error: 'Table not found' }, { status: 404 });
  }
  return NextResponse.json({ table: rows[0] });
}
