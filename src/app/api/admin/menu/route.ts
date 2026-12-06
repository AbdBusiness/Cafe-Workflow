import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';

function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/') && trimmed.length <= 350_000) return trimmed;
  if (trimmed.startsWith('/images/')) return trimmed.slice(0, 255);
  return '';
}

export async function POST(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    category?: string;
    name?: string;
    description?: string;
    priceRupees?: number;
    dietaryFlag?: 'veg' | 'non_veg' | 'egg';
    imageUrl?: string;
  };

  const category = (body.category || '').trim().slice(0, 64);
  const name = (body.name || '').trim().slice(0, 128);
  const description = (body.description || '').trim().slice(0, 255);
  const priceRupees = Number(body.priceRupees);
  const dietaryFlag = body.dietaryFlag ?? 'veg';
  const imageUrl = sanitizeImageUrl(body.imageUrl);

  if (!category || !name || !Number.isFinite(priceRupees) || priceRupees < 0) {
    return NextResponse.json({ error: 'Valid category, name, and non-negative price required' }, { status: 400 });
  }
  if (!['veg', 'non_veg', 'egg'].includes(dietaryFlag)) {
    return NextResponse.json({ error: 'Invalid dietary flag' }, { status: 400 });
  }

  const pricePaise = Math.round(priceRupees * 100);
  const rows = await query(
    `INSERT INTO menu_items (tenant_id, category, name, description, price_paise, dietary_flag, image_url, is_available)
     VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)
     RETURNING id, category, name, description, price_paise, dietary_flag, image_url, is_available`,
    [session.tenantId, category, name, description, pricePaise, dietaryFlag, imageUrl]
  );
  return NextResponse.json({ item: rows[0] }, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getSession('owner');
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    id?: string;
    isAvailable?: boolean;
    priceRupees?: number;
    name?: string;
    description?: string;
    imageUrl?: string;
  };

  if (!body.id) {
    return NextResponse.json({ error: 'Menu item ID is required' }, { status: 400 });
  }

  const updates: string[] = [];
  const params: unknown[] = [body.id, session.tenantId];

  if (typeof body.isAvailable === 'boolean') {
    params.push(body.isAvailable);
    updates.push(`is_available = $${params.length}`);
  }
  if (body.priceRupees !== undefined) {
    const val = Number(body.priceRupees);
    if (!Number.isFinite(val) || val < 0) {
      return NextResponse.json({ error: 'Invalid price' }, { status: 400 });
    }
    params.push(Math.round(val * 100));
    updates.push(`price_paise = $${params.length}`);
  }
  if (typeof body.name === 'string' && body.name.trim()) {
    params.push(body.name.trim().slice(0, 128));
    updates.push(`name = $${params.length}`);
  }
  if (typeof body.description === 'string') {
    params.push(body.description.trim().slice(0, 255));
    updates.push(`description = $${params.length}`);
  }
  if (body.imageUrl !== undefined) {
    params.push(sanitizeImageUrl(body.imageUrl));
    updates.push(`image_url = $${params.length}`);
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
  }

  const rows = await query(
    `UPDATE menu_items SET ${updates.join(', ')}
     WHERE id = $1 AND tenant_id = $2
     RETURNING id, category, name, description, price_paise, dietary_flag, image_url, is_available`,
    params
  );

  if (!rows[0]) {
    return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
  }
  return NextResponse.json({ item: rows[0] });
}
