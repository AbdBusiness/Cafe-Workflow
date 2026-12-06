import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
  try {
    await query('SELECT 1 AS ok');
    return NextResponse.json({ ok: true, db: 'connected', ts: new Date().toISOString() });
  } catch (err) {
    console.error('Health check failed:', err);
    return NextResponse.json({ ok: false, db: 'disconnected' }, { status: 503 });
  }
}
