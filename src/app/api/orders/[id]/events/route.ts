import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTableByToken } from '@/lib/tenant';
import { createTenantSseResponse } from '@/lib/sse';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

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

  return createTenantSseResponse({
    tenantId: resolved.tenant.id,
    signal: req.signal,
    filter: (evt) => evt.orderId === id,
    onEventData: async () => {
      const rows = await query<{
        id: string;
        order_number: number;
        table_label: string;
        order_status: string;
        payment_mode: string;
        payment_status: string;
        subtotal_paise: number;
        updated_at: string;
      }>(
        `SELECT id, order_number, table_label, order_status, payment_mode,
                payment_status, subtotal_paise, updated_at
         FROM orders
         WHERE id = $1 AND tenant_id = $2 AND table_id = $3
         LIMIT 1`,
        [id, resolved.tenant.id, resolved.table.id]
      );
      return { order: rows[0] ?? null };
    },
  });
}
