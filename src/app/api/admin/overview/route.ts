import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { getTenantMenu } from '@/lib/tenant';

type TimeRange = 'today' | '7w' | 'mtd' | 'qtd' | 'ytd';
type PaymentFilter = 'all' | 'upi_qr' | 'pay_at_counter';

function getStartDateExpression(range: TimeRange): string {
  switch (range) {
    case '7w':
      return `NOW() - INTERVAL '49 days'`;
    case 'mtd':
      return `DATE_TRUNC('month', NOW())`;
    case 'qtd':
      return `DATE_TRUNC('quarter', NOW())`;
    case 'ytd':
      return `DATE_TRUNC('year', NOW())`;
    case 'today':
    default:
      return `DATE_TRUNC('day', NOW())`;
  }
}

export async function GET(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const rawRange = url.searchParams.get('range') || 'today';
  const rawPay = url.searchParams.get('pay') || 'all';

  const range: TimeRange = (['today', '7w', 'mtd', 'qtd', 'ytd'] as const).includes(rawRange as TimeRange)
    ? (rawRange as TimeRange)
    : 'today';
  const payFilter: PaymentFilter = (['all', 'upi_qr', 'pay_at_counter'] as const).includes(
    rawPay as PaymentFilter
  )
    ? (rawPay as PaymentFilter)
    : 'all';

  const sinceExpr = getStartDateExpression(range);
  const orderParams: unknown[] = [session.tenantId];
  let payClause = '';
  if (payFilter !== 'all') {
    orderParams.push(payFilter);
    payClause = `AND payment_mode = $2`;
  }

  const [tenants, menu, tables, staffPins, recentOrders, summary] = await Promise.all([
    query(
      `SELECT id, slug, name, tagline, address, hours, google_maps_url,
              google_reviews_url, google_rating, external_website_url,
              logo_url, cover_url, upi_vpa, upi_merchant_name,
              static_qr_data_url, allow_counter_pay, allow_upi_pay
       FROM tenants WHERE id = $1`,
      [session.tenantId]
    ),
    getTenantMenu(session.tenantId),
    query(
      `SELECT id, table_label, table_token, is_active, created_at
       FROM cafe_tables WHERE tenant_id = $1 ORDER BY table_label ASC`,
      [session.tenantId]
    ),
    query(
      `SELECT id, label, is_active, created_at
       FROM staff_pins WHERE tenant_id = $1 ORDER BY created_at ASC`,
      [session.tenantId]
    ),
    query(
      `SELECT id, order_number, table_label, items_json, subtotal_paise,
              payment_mode, payment_status, order_status, created_at
       FROM orders
       WHERE tenant_id = $1
         AND created_at >= ${sinceExpr}
         ${payClause}
       ORDER BY created_at DESC
       LIMIT 100`,
      orderParams
    ),
    query<{
      total_orders: string;
      total_paise: string;
      upi_paise: string;
      counter_paise: string;
    }>(
      `SELECT
         COUNT(*)::text AS total_orders,
         COALESCE(SUM(subtotal_paise), 0)::text AS total_paise,
         COALESCE(SUM(subtotal_paise) FILTER (WHERE payment_mode = 'upi_qr'), 0)::text AS upi_paise,
         COALESCE(SUM(subtotal_paise) FILTER (WHERE payment_mode = 'pay_at_counter'), 0)::text AS counter_paise
       FROM orders
       WHERE tenant_id = $1
         AND created_at >= ${sinceExpr}
         ${payClause}`,
      orderParams
    ),
  ]);

  return NextResponse.json({
    tenant: tenants[0] ?? null,
    menu,
    tables,
    staffPins,
    recentOrders,
    summary: {
      totalOrders: Number(summary[0]?.total_orders ?? 0),
      totalPaise: Number(summary[0]?.total_paise ?? 0),
      upiPaise: Number(summary[0]?.upi_paise ?? 0),
      counterPaise: Number(summary[0]?.counter_paise ?? 0),
    },
  });
}
