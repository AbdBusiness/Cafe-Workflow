import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { withTransaction } from '@/lib/db';
import { buildUpiUri, computeOrderTotal, RequestedOrderItem } from '@/lib/pricing';
import { publishOrderEvent } from '@/lib/events';
import { resolveTableByToken } from '@/lib/tenant';
import { OrderPaymentMode, OrderPaymentStatus } from '@/lib/orders';

interface CreateOrderBody {
  tableToken?: string;
  paymentMode?: OrderPaymentMode;
  customerNote?: string;
  guestName?: string;
  guestPhone?: string;
  consentCafeOffers?: boolean;
  consentPlatformOffers?: boolean;
  idempotencyKey?: string;
  items?: RequestedOrderItem[];
}

function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/[^\d+]/g, '').trim();
  return digits.length >= 7 ? digits.slice(0, 24) : '';
}

function initialPaymentStatus(mode: OrderPaymentMode): OrderPaymentStatus {
  switch (mode) {
    case 'upi_qr':
      return 'pending_verify';
    case 'cash':
      return 'pending_cash';
    case 'credit_card':
      return 'card_requested';
    case 'pay_at_counter':
    default:
      return 'pending_counter';
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateOrderBody;
    const tableToken = typeof body.tableToken === 'string' ? body.tableToken.trim() : '';
    const paymentMode = body.paymentMode;
    const customerNote = typeof body.customerNote === 'string' ? body.customerNote.trim().slice(0, 240) : '';
    const guestName = typeof body.guestName === 'string' ? body.guestName.trim().slice(0, 64) : '';
    const guestPhone = normalizePhone(body.guestPhone);
    const consentCafeOffers = Boolean(body.consentCafeOffers);
    const consentPlatformOffers = Boolean(body.consentPlatformOffers);
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.length >= 8
        ? body.idempotencyKey.slice(0, 96)
        : '';

    if (!tableToken || !idempotencyKey) {
      return NextResponse.json({ error: 'Missing table token or idempotency key' }, { status: 400 });
    }
    if (
      paymentMode !== 'upi_qr' &&
      paymentMode !== 'cash' &&
      paymentMode !== 'credit_card' &&
      paymentMode !== 'pay_at_counter'
    ) {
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
    if (paymentMode === 'cash' && !tenant.allow_cash_pay && !tenant.allow_counter_pay) {
      return NextResponse.json({ error: 'Cash payment is currently disabled' }, { status: 400 });
    }
    if (paymentMode === 'credit_card' && !tenant.allow_credit_card_pay && !tenant.allow_counter_pay) {
      return NextResponse.json({ error: 'Credit Card payment is currently disabled' }, { status: 400 });
    }
    if (paymentMode === 'pay_at_counter' && !tenant.allow_counter_pay) {
      return NextResponse.json({ error: 'Counter payment is currently disabled' }, { status: 400 });
    }

    const result = await withTransaction(async (client) => {
      // Idempotency check
      const dup = await client.query<{
        id: string;
        table_session_id: string | null;
        order_number: number;
        subtotal_paise: number;
        order_status: string;
        payment_status: string;
      }>(
        `SELECT id, table_session_id, order_number, subtotal_paise, order_status, payment_status
         FROM orders WHERE tenant_id = $1 AND idempotency_key = $2 LIMIT 1`,
        [tenant.id, idempotencyKey]
      );
      if (dup.rows[0]) {
        return { order: dup.rows[0], isDuplicate: true };
      }

      // Ensure an open table_session exists (race-safe across decoupled guest phones)
      await client.query(
        `INSERT INTO table_sessions (tenant_id, table_id, status)
         VALUES ($1, $2, 'open')
         ON CONFLICT (table_id) WHERE status = 'open' DO NOTHING`,
        [tenant.id, table.id]
      );
      const sessRes = await client.query<{ id: string }>(
        `SELECT id FROM table_sessions WHERE table_id = $1 AND status = 'open' LIMIT 1`,
        [table.id]
      );
      const tableSessionId = sessRes.rows[0]?.id ?? null;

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

      const paymentStatus = initialPaymentStatus(paymentMode);
      const insertRes = await client.query<{
        id: string;
        table_session_id: string | null;
        order_number: number;
        subtotal_paise: number;
        order_status: string;
        payment_status: string;
      }>(
        `INSERT INTO orders (
          tenant_id, table_session_id, order_number, table_id, table_label,
          guest_name, guest_phone, items_json, subtotal_paise, customer_note,
          payment_mode, payment_status, order_status, idempotency_key
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'incoming',$13)
        RETURNING id, table_session_id, order_number, subtotal_paise, order_status, payment_status`,
        [
          tenant.id,
          tableSessionId,
          orderNumber,
          table.id,
          table.table_label,
          guestName,
          guestPhone,
          JSON.stringify(lines),
          subtotalPaise,
          customerNote,
          paymentMode,
          paymentStatus,
          idempotencyKey,
        ]
      );

      // Capture guest in Owner CRM when phone provided (storing ONLY cafe consent in tenant CRM)
      if (guestPhone) {
        await client.query(
          `INSERT INTO customers (
             tenant_id, name, phone, visit_count, total_spend_paise,
             consent_cafe_offers, consent_notice_version, consent_source,
             consent_recorded_at, consent_withdrawn_at, last_visited_at
           ) VALUES (
             $1, $2, $3, 1, $4,
             $5, CASE WHEN $5 THEN 'dpdp-2026-v1' ELSE '' END, 'table_order_slip',
             CASE WHEN $5 THEN NOW() ELSE NULL END, NULL, NOW()
           )
           ON CONFLICT (tenant_id, phone) DO UPDATE SET
             name = COALESCE(NULLIF(EXCLUDED.name, ''), customers.name),
             visit_count = customers.visit_count + 1,
             total_spend_paise = customers.total_spend_paise + EXCLUDED.total_spend_paise,
             consent_cafe_offers = customers.consent_cafe_offers OR EXCLUDED.consent_cafe_offers,
             consent_notice_version = CASE
               WHEN EXCLUDED.consent_cafe_offers THEN 'dpdp-2026-v1'
               ELSE customers.consent_notice_version
             END,
             consent_source = CASE
               WHEN EXCLUDED.consent_cafe_offers THEN 'table_order_slip'
               ELSE customers.consent_source
             END,
             consent_recorded_at = CASE
               WHEN EXCLUDED.consent_cafe_offers THEN COALESCE(customers.consent_recorded_at, NOW())
               ELSE customers.consent_recorded_at
             END,
             consent_withdrawn_at = CASE
               WHEN EXCLUDED.consent_cafe_offers THEN NULL
               ELSE customers.consent_withdrawn_at
             END,
             last_visited_at = NOW()`,
          [tenant.id, guestName, guestPhone, subtotalPaise, consentCafeOffers]
        );

        // Store Platform Dine Club opt-in ONLY in isolated platform table (never visible to cafe owner)
        if (consentPlatformOffers) {
          await client.query(
            `INSERT INTO platform_dine_club_consents (
               phone, name, source_tenant_id, consent_granted,
               consent_notice_version, consent_recorded_at, consent_withdrawn_at, updated_at
             ) VALUES ($1, $2, $3, TRUE, 'dpdp-2026-v1', NOW(), NULL, NOW())
             ON CONFLICT (phone) DO UPDATE SET
               name = COALESCE(NULLIF(EXCLUDED.name, ''), platform_dine_club_consents.name),
               consent_granted = TRUE,
               consent_notice_version = 'dpdp-2026-v1',
               consent_recorded_at = COALESCE(platform_dine_club_consents.consent_recorded_at, NOW()),
               consent_withdrawn_at = NULL,
               updated_at = NOW()`,
            [guestPhone, guestName, tenant.id]
          );
        }
      }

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
