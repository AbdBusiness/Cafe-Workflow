import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifySecret } from '@/lib/crypto';
import { clearSessionCookie, setSessionCookie } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const accounts = await query<{ id: string; tenant_id: string; email: string; password_hash: string }>(
      'SELECT id, tenant_id, email, password_hash FROM owner_accounts WHERE LOWER(email) = $1 LIMIT 1',
      [email]
    );
    const owner = accounts[0];
    if (!owner || !verifySecret(password, owner.password_hash)) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    await setSessionCookie({
      role: 'owner',
      tenantId: owner.tenant_id,
      actorId: owner.id,
      label: owner.email,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Owner auth error:', err);
    return NextResponse.json({ error: 'Authentication failed' }, { status: 500 });
  }
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
