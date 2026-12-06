import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { publishOrderEvent } from '@/lib/events';
import { resolveTableByToken } from '@/lib/tenant';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(req.url);
  const tableToken = url.searchParams.get('tableToken') || '';
  const resolved = await resolveTableByToken(tableToken);
  if (!resolved) {
    return NextResponse.json({ error: 'Unauthorized table access' }, { status: 403 });
  }

  const rows = await query<{
    id: string;
    order_number: number;
    table_label: string;
    items_json: unknown;
    subtotal_paise: number;
    customer_note: string;
    payment_mode: string;
    payment_status: string;
    order_status: string;
    created_at: string;
  }>(
    `SELECT id, order_number, table_label, items_json, subtotal_paise, customer_note,
            payment_mode, payment_status, order_status, created_at
     FROM orders
     WHERE id = $1 AND tenant_id = $2 AND table_id = $3
     LIMIT 1`,
    [id, resolved.tenant.id, resolved.table.id]
  );

  if (!rows[0]) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  return NextResponse.json({ order: rows[0] });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    orderStatus?: 'incoming' | 'preparing' | 'ready' | 'served';
    paymentStatus?: 'pending_verify' | 'pending_counter' | 'verified_paid';
  };

  const validStatuses = new Set(['incoming', 'preparing', 'ready', 'served']);
  const validPayment = new Set(['pending_verify', 'pending_counter', 'verified_paid']);

  const updates: string[] = [];
  const params: unknown[] = [id, session.tenantId];

  if (body.orderStatus) {
    if (!validStatuses.has(body.orderStatus)) {
      return NextResponse.json({ error: 'Invalid order status' }, { status: 400 });
    }
    params.push(body.orderStatus);
    updates.push(`order_status = $${params.length}`);
  }

  if (body.paymentStatus) {
    if (!validPayment.has(body.paymentStatus)) {
      return NextResponse.json({ error: 'Invalid payment status' }, { status: 400 });
    }
    params.push(body.paymentStatus);
    updates.push(`payment_status = $${params.length}`);
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: 'No updates specified' }, { status: 400 });
  }

  updates.push('updated_at = NOW()');

  const rows = await query<{
    id: string;
    order_number: number;
    order_status: string;
    payment_status: string;
  }>(
    `UPDATE orders SET ${updates.join(', ')}
     WHERE id = $1 AND tenant_id = $2
     RETURNING id, order_number, order_status, payment_status`,
    params
  );

  if (!rows[0]) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  publishOrderEvent({
    type: 'order_updated',
    tenantId: session.tenantId,
    orderId: rows[0].id,
  });

  return NextResponse.json({ order: rows[0] });
}
