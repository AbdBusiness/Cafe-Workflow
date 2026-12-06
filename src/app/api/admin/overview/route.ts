import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { getTenantMenu, TENANT_SELECT_COLUMNS } from '@/lib/tenant';
import { fetchTableOccupancy } from '@/lib/orders';

type TimeRange = 'today' | '7d' | 'mtd' | 'qtd' | 'ytd';
type PaymentFilter = 'all' | 'upi_qr' | 'cash' | 'credit_card';

function getStartDateExpression(range: TimeRange): string {
  switch (range) {
    case '7d':
      return `NOW() - INTERVAL '7 days'`;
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

  const range: TimeRange = (['today', '7d', 'mtd', 'qtd', 'ytd'] as const).includes(rawRange as TimeRange)
    ? (rawRange as TimeRange)
    : 'today';
  const payFilter: PaymentFilter = (['all', 'upi_qr', 'cash', 'credit_card'] as const).includes(
    rawPay as PaymentFilter
  )
    ? (rawPay as PaymentFilter)
    : 'all';

  const sinceExpr = getStartDateExpression(range);
  const orderParams: unknown[] = [session.tenantId];
  let payClause = '';
  if (payFilter === 'upi_qr') {
    orderParams.push('upi_qr');
    payClause = `AND payment_mode = $2`;
  } else if (payFilter === 'cash') {
    payClause = `AND payment_mode IN ('cash', 'pay_at_counter')`;
  } else if (payFilter === 'credit_card') {
    orderParams.push('credit_card');
    payClause = `AND payment_mode = $2`;
  }

  const [tenants, menu, tables, tableOccupancy, staffPins, recentOrders, summary, customerStats, integrations] =
    await Promise.all([
      query(`SELECT ${TENANT_SELECT_COLUMNS} FROM tenants WHERE id = $1`, [session.tenantId]),
      getTenantMenu(session.tenantId),
      query(
        `SELECT id, table_label, table_token, is_active, created_at
         FROM cafe_tables WHERE tenant_id = $1 ORDER BY table_label ASC`,
        [session.tenantId]
      ),
      fetchTableOccupancy(session.tenantId),
      query(
        `SELECT id, label, is_active, created_at
         FROM staff_pins WHERE tenant_id = $1 ORDER BY created_at ASC`,
        [session.tenantId]
      ),
      query(
        `SELECT id, table_session_id, order_number, table_label, guest_name, guest_phone,
                items_json, subtotal_paise, payment_mode, payment_status, card_last4,
                order_status, created_at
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
        cash_paise: string;
        card_paise: string;
      }>(
        `SELECT
           COUNT(*)::text AS total_orders,
           COALESCE(SUM(subtotal_paise), 0)::text AS total_paise,
           COALESCE(SUM(subtotal_paise) FILTER (WHERE payment_mode = 'upi_qr'), 0)::text AS upi_paise,
           COALESCE(SUM(subtotal_paise) FILTER (WHERE payment_mode IN ('cash', 'pay_at_counter')), 0)::text AS cash_paise,
           COALESCE(SUM(subtotal_paise) FILTER (WHERE payment_mode = 'credit_card'), 0)::text AS card_paise
         FROM orders
         WHERE tenant_id = $1
           AND created_at >= ${sinceExpr}
           ${payClause}`,
        orderParams
      ),
      query<{ total_customers: string; opted_in_cafe: string }>(
        `SELECT
           COUNT(*)::text AS total_customers,
           COUNT(*) FILTER (WHERE consent_cafe_offers = TRUE AND consent_withdrawn_at IS NULL)::text AS opted_in_cafe
         FROM customers WHERE tenant_id = $1`,
        [session.tenantId]
      ),
      query<{
        provider: string;
        external_account_id: string;
        external_label: string;
        meta: Record<string, unknown>;
        is_active: boolean;
        updated_at: string;
      }>(
        `SELECT provider, external_account_id, external_label, meta, is_active, updated_at
         FROM tenant_integrations WHERE tenant_id = $1`,
        [session.tenantId]
      ),
    ]);

  return NextResponse.json({
    tenant: tenants[0] ?? null,
    menu,
    tables,
    tableOccupancy,
    staffPins,
    recentOrders,
    crmStats: {
      totalCustomers: Number(customerStats[0]?.total_customers ?? 0),
      optedInCafe: Number(customerStats[0]?.opted_in_cafe ?? 0),
    },
    integrations,
    summary: {
      totalOrders: Number(summary[0]?.total_orders ?? 0),
      totalPaise: Number(summary[0]?.total_paise ?? 0),
      upiPaise: Number(summary[0]?.upi_paise ?? 0),
      cashPaise: Number(summary[0]?.cash_paise ?? 0),
      cardPaise: Number(summary[0]?.card_paise ?? 0),
      counterPaise: Number(summary[0]?.cash_paise ?? 0) + Number(summary[0]?.card_paise ?? 0),
    },
  });
}
