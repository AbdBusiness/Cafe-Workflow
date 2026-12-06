import { query } from './db';

export type OrderPaymentMode = 'upi_qr' | 'cash' | 'credit_card' | 'pay_at_counter';
export type OrderPaymentStatus =
  | 'pending_verify'
  | 'pending_counter'
  | 'pending_cash'
  | 'card_requested'
  | 'card_processing'
  | 'card_failed'
  | 'verified_paid';

export interface StaffOrderRow {
  id: string;
  table_session_id: string | null;
  order_number: number;
  table_label: string;
  guest_name: string;
  guest_phone: string;
  items_json: Array<{
    menuItemId: string;
    name: string;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  subtotal_paise: number;
  customer_note: string;
  payment_mode: OrderPaymentMode;
  payment_status: OrderPaymentStatus;
  card_last4: string;
  order_status: 'incoming' | 'preparing' | 'ready' | 'served';
  created_at: string;
}

export interface TableOccupancyRow {
  id: string;
  table_label: string;
  table_token: string;
  session_id: string | null;
  opened_at: string | null;
  order_count: number;
  unpaid_count: number;
  total_paise: number;
}

export async function fetchActiveStaffOrders(tenantId: string): Promise<StaffOrderRow[]> {
  return query<StaffOrderRow>(
    `SELECT id, table_session_id, order_number, table_label, guest_name, guest_phone,
            items_json, subtotal_paise, customer_note, payment_mode, payment_status,
            card_last4, order_status, created_at
     FROM orders
     WHERE tenant_id = $1 AND (order_status <> 'served' OR payment_status <> 'verified_paid')
     ORDER BY created_at ASC`,
    [tenantId]
  );
}

export async function fetchActiveKitchenOrders(tenantId: string): Promise<StaffOrderRow[]> {
  return query<StaffOrderRow>(
    `SELECT id, table_session_id, order_number, table_label, guest_name, guest_phone,
            items_json, subtotal_paise, customer_note, payment_mode, payment_status,
            card_last4, order_status, created_at
     FROM orders
     WHERE tenant_id = $1 AND order_status <> 'served'
     ORDER BY created_at ASC`,
    [tenantId]
  );
}

export async function fetchTableOccupancy(tenantId: string): Promise<TableOccupancyRow[]> {
  const rows = await query<{
    id: string;
    table_label: string;
    table_token: string;
    session_id: string | null;
    opened_at: string | null;
    order_count: string;
    unpaid_count: string;
    total_paise: string;
  }>(
    `SELECT
       t.id,
       t.table_label,
       t.table_token,
       s.id AS session_id,
       s.opened_at,
       COUNT(o.id)::text AS order_count,
       COUNT(o.id) FILTER (WHERE o.payment_status <> 'verified_paid')::text AS unpaid_count,
       COALESCE(SUM(o.subtotal_paise), 0)::text AS total_paise
     FROM cafe_tables t
     LEFT JOIN table_sessions s
       ON s.table_id = t.id AND s.status = 'open'
     LEFT JOIN orders o
       ON o.table_session_id = s.id
     WHERE t.tenant_id = $1 AND t.is_active = TRUE
     GROUP BY t.id, t.table_label, t.table_token, s.id, s.opened_at
     ORDER BY t.table_label ASC`,
    [tenantId]
  );

  return rows.map((r) => ({
    id: r.id,
    table_label: r.table_label,
    table_token: r.table_token,
    session_id: r.session_id,
    opened_at: r.opened_at,
    order_count: Number(r.order_count ?? 0),
    unpaid_count: Number(r.unpaid_count ?? 0),
    total_paise: Number(r.total_paise ?? 0),
  }));
}
