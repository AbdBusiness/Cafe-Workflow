import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { withTransaction } from '@/lib/db';
import { buildUpiUri, computeOrderTotal, RequestedOrderItem } from '@/lib/pricing';
import { publishOrderEvent } from '@/lib/events';
import { resolveTableByToken } from '@/lib/tenant';

interface CreateOrderBody {
  tableToken?: string;
  paymentMode?: 'upi_qr' | 'pay_at_counter';
  customerNote?: string;
  idempotencyKey?: string;
  items?: RequestedOrderItem[];
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateOrderBody;
    const tableToken = typeof body.tableToken === 'string' ? body.tableToken.trim() : '';
    const paymentMode = body.paymentMode;
    const customerNote = typeof body.customerNote === 'string' ? body.customerNote.trim().slice(0, 240) : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.length >= 8
        ? body.idempotencyKey.slice(0, 96)
        : '';

    if (!tableToken || !idempotencyKey) {
      return NextResponse.json({ error: 'Missing table token or idempotency key' }, { status: 400 });
    }
    if (paymentMode !== 'upi_qr' && paymentMode !== 'pay_at_counter') {
      return NextResponse.json({ error: 'Invalid payment mode' }, { status: 400 });
    }

    const resolved = await resolveTableByToken(tableToken);
    if (!resolved) {
      return NextResponse.json({ error: 'Table QR is invalid or rotated' }, { status: 404 });
    }
    const { table, tenant } = resolved;

    if (paymentMode === 'upi_qr' && !tenant.allow_upi_pay) {
      return NextResponse.json({ error: 'UPI payment is currently disabled' }, { status: 400 });
    }
    if (paymentMode === 'pay_at_counter' && !tenant.allow_counter_pay) {
      return NextResponse.json({ error: 'Counter payment is currently disabled' }, { status: 400 });
    }

    const result = await withTransaction(async (client) => {
      // Idempotency check
      const dup = await client.query<{
        id: string;
        order_number: number;
        subtotal_paise: number;
        order_status: string;
        payment_status: string;
      }>(
        `SELECT id, order_number, subtotal_paise, order_status, payment_status
         FROM orders WHERE tenant_id = $1 AND idempotency_key = $2 LIMIT 1`,
        [tenant.id, idempotencyKey]
      );
      if (dup.rows[0]) {
        return { order: dup.rows[0], isDuplicate: true };
      }

      const menuRes = await client.query<{
        id: string;
        name: string;
        price_paise: number;
        is_available: boolean;
      }>(
        'SELECT id, name, price_paise, is_available FROM menu_items WHERE tenant_id = $1',
        [tenant.id]
      );

      const catalog = menuRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        pricePaise: r.price_paise,
        isAvailable: r.is_available,
      }));

      const { lines, subtotalPaise } = computeOrderTotal(catalog, body.items ?? []);

      const seqRes = await client.query<{ order_number: number }>(
        `UPDATE tenants SET next_order_number = next_order_number + 1
         WHERE id = $1
         RETURNING next_order_number - 1 AS order_number`,
        [tenant.id]
      );
      const orderNumber = seqRes.rows[0].order_number;

      const paymentStatus = paymentMode === 'upi_qr' ? 'pending_verify' : 'pending_counter';
      const insertRes = await client.query<{
        id: string;
        order_number: number;
        subtotal_paise: number;
        order_status: string;
        payment_status: string;
      }>(
        `INSERT INTO orders (
          tenant_id, order_number, table_id, table_label, items_json,
          subtotal_paise, customer_note, payment_mode, payment_status,
          order_status, idempotency_key
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'incoming',$10)
        RETURNING id, order_number, subtotal_paise, order_status, payment_status`,
        [
          tenant.id,
          orderNumber,
          table.id,
          table.table_label,
          JSON.stringify(lines),
          subtotalPaise,
          customerNote,
          paymentMode,
          paymentStatus,
          idempotencyKey,
        ]
      );

      return { order: insertRes.rows[0], isDuplicate: false };
    });

    if (!result.isDuplicate) {
      publishOrderEvent({
        type: 'order_created',
        tenantId: tenant.id,
        orderId: result.order.id,
      });
    }

    let upiUri: string | null = null;
    let upiQrDataUrl: string | null = null;
    if (paymentMode === 'upi_qr' && tenant.upi_vpa) {
      upiUri = buildUpiUri({
        vpa: tenant.upi_vpa,
        merchantName: tenant.upi_merchant_name || tenant.name,
        amountPaise: result.order.subtotal_paise,
        orderNumber: result.order.order_number,
      });
      upiQrDataUrl = await QRCode.toDataURL(upiUri, { width: 220, margin: 1 });
    }

    return NextResponse.json({
      order: result.order,
      tableLabel: table.table_label,
      upiUri,
      upiQrDataUrl: upiQrDataUrl || tenant.static_qr_data_url || null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to place order';
    const isClientErr = /sold out|at least one|quantity|not found|invalid/i.test(message);
    return NextResponse.json({ error: message }, { status: isClientErr ? 400 : 500 });
  }
}
