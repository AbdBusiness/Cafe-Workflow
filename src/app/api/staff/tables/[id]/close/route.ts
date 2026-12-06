import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { publishOrderEvent } from '@/lib/events';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const rows = await query<{ id: string }>(
    `UPDATE table_sessions
     SET status = 'closed', closed_at = NOW()
     WHERE table_id = $1 AND tenant_id = $2 AND status = 'open'
     RETURNING id`,
    [id, session.tenantId]
  );

  publishOrderEvent({
    type: 'order_updated',
    tenantId: session.tenantId,
    orderId: rows[0]?.id ?? id,
  });

  return NextResponse.json({ ok: true, closedCount: rows.length });
}
