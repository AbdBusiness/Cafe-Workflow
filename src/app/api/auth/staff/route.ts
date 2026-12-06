import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifySecret } from '@/lib/crypto';
import { clearSessionCookie, setSessionCookie } from '@/lib/auth';
import { getPrimaryTenant } from '@/lib/tenant';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { pin?: string };
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
    if (!/^\d{4,8}$/.test(pin)) {
      return NextResponse.json({ error: 'Enter a valid 4-8 digit PIN' }, { status: 400 });
    }

    const tenant = await getPrimaryTenant();
    if (!tenant) {
      return NextResponse.json({ error: 'Cafe not initialized' }, { status: 404 });
    }

    const pins = await query<{ id: string; label: string; pin_hash: string }>(
      'SELECT id, label, pin_hash FROM staff_pins WHERE tenant_id = $1 AND is_active = TRUE',
      [tenant.id]
    );

    const matched = pins.find((row) => verifySecret(pin, row.pin_hash));
    if (!matched) {
      return NextResponse.json({ error: 'Invalid Staff PIN' }, { status: 401 });
    }

    await setSessionCookie({
      role: 'staff',
      tenantId: tenant.id,
      actorId: matched.id,
      label: matched.label,
    });

    return NextResponse.json({ ok: true, label: matched.label, cafeName: tenant.name });
  } catch (err) {
    console.error('Staff auth error:', err);
    return NextResponse.json({ error: 'Authentication failed' }, { status: 500 });
  }
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
