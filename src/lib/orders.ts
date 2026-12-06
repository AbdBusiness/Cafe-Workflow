import { query } from './db';

export interface StaffOrderRow {
  id: string;
  order_number: number;
  table_label: string;
  items_json: Array<{
    menuItemId: string;
    name: string;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  subtotal_paise: number;
  customer_note: string;
  payment_mode: 'upi_qr' | 'pay_at_counter';
  payment_status: 'pending_verify' | 'pending_counter' | 'verified_paid';
  order_status: 'incoming' | 'preparing' | 'ready' | 'served';
  created_at: string;
}

export async function fetchActiveStaffOrders(tenantId: string): Promise<StaffOrderRow[]> {
  return query<StaffOrderRow>(
    `SELECT id, order_number, table_label, items_json, subtotal_paise,
            customer_note, payment_mode, payment_status, order_status, created_at
     FROM orders
     WHERE tenant_id = $1 AND order_status <> 'served'
     ORDER BY created_at ASC`,
    [tenantId]
  );
}
