import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';

function csvCell(val: unknown): string {
  const str = String(val ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export async function GET() {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const orders = await query<{
    order_number: number;
    table_label: string;
    subtotal_paise: number;
    payment_mode: string;
    payment_status: string;
    order_status: string;
    created_at: string;
    items_json: Array<{ name: string; quantity: number }>;
  }>(
    `SELECT order_number, table_label, subtotal_paise, payment_mode,
            payment_status, order_status, created_at, items_json
     FROM orders
     WHERE tenant_id = $1
     ORDER BY created_at DESC`,
    [session.tenantId]
  );

  const lines = [
    ['Order #', 'Table', 'Items', 'Amount (INR)', 'Payment Mode', 'Payment Status', 'Order Status', 'Timestamp'].join(','),
  ];

  for (const row of orders) {
    const itemsText = row.items_json.map((i) => `${i.quantity}x ${i.name}`).join('; ');
    const inr = (row.subtotal_paise / 100).toFixed(2);
    lines.push(
      [
        csvCell(row.order_number),
        csvCell(row.table_label),
        csvCell(itemsText),
        csvCell(inr),
        csvCell(row.payment_mode),
        csvCell(row.payment_status),
        csvCell(row.order_status),
        csvCell(new Date(row.created_at).toISOString()),
      ].join(',')
    );
  }

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="cafe-orders-ledger.csv"',
    },
  });
}
