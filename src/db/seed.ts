import fs from 'node:fs';
import path from 'node:path';
import { getPool } from '../lib/db';
import { generateTableToken, hashSecret } from '../lib/crypto';

function loadEnvFile(fileName: string): void {
  const fullPath = path.join(process.cwd(), fileName);
  if (!fs.existsSync(fullPath)) return;
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

async function seed() {
  loadEnvFile('.env.local');
  loadEnvFile('.env');

  const pool = getPool();
  const ownerEmail = process.env.DEMO_OWNER_EMAIL || 'owner@mykonoscafe.local';
  const ownerPassword = process.env.DEMO_OWNER_PASSWORD || 'Mykonos@2026!';
  const staffPin = process.env.DEMO_STAFF_PIN || '1234';

  const existing = await pool.query<{ id: string }>(
    'SELECT id FROM tenants WHERE slug = $1',
    ['the-mykonos']
  );

  let tenantId: string;
  if (existing.rows.length > 0) {
    tenantId = existing.rows[0].id;
    console.log('Seed tenant already exists:', tenantId);
  } else {
    const res = await pool.query<{ id: string }>(
      `INSERT INTO tenants (
        slug, name, tagline, address, hours,
        google_maps_url, google_reviews_url, google_rating,
        external_website_url, upi_vpa, upi_merchant_name,
        allow_counter_pay, allow_upi_pay
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,TRUE,TRUE)
      RETURNING id`,
      [
        'the-mykonos',
        'The Mykonos Cafe',
        'Santorini-inspired specialty coffee, cold brews & artisan bistro bites in Nashik.',
        'College Road, Near BYK Campus, Nashik, Maharashtra 422005',
        '10:00 AM - 11:30 PM (Daily)',
        'https://maps.google.com/?q=College+Road+Nashik',
        'https://maps.google.com/?q=The+Mykonos+Cafe+Nashik',
        '4.6',
        '',
        'mykonoscafe@okhdfcbank',
        'The Mykonos Cafe',
      ]
    );
    tenantId = res.rows[0].id;

    await pool.query(
      'INSERT INTO owner_accounts (tenant_id, email, password_hash) VALUES ($1, $2, $3)',
      [tenantId, ownerEmail, hashSecret(ownerPassword)]
    );

    await pool.query(
      'INSERT INTO staff_pins (tenant_id, label, pin_hash) VALUES ($1, $2, $3)',
      [tenantId, 'Main Kitchen Tablet', hashSecret(staffPin)]
    );

    const tableLabels = ['Table 01', 'Table 02', 'Table 03', 'Table 04', 'Garden 01'];
    for (const label of tableLabels) {
      await pool.query(
        'INSERT INTO cafe_tables (tenant_id, table_label, table_token) VALUES ($1, $2, $3)',
        [tenantId, label, generateTableToken()]
      );
    }

    const menuSeed: Array<[string, string, string, number, 'veg' | 'non_veg' | 'egg', boolean, number]> = [
      ['Cold Coffee', 'Signature Thick Cold Coffee', 'Roasted Arabica blended with cream and crushed ice', 14000, 'veg', true, 1],
      ['Cold Coffee', 'Hazelnut Iced Frappe', 'Rich espresso, hazelnut syrup, chilled milk', 17000, 'veg', true, 2],
      ['Cold Coffee', 'Classic Iced Americano', 'Double shot espresso over crystal ice', 12000, 'veg', true, 3],
      ['Quick Bites', 'Paneer Tikka Grilled Sandwich', 'Smoked paneer, mint mayo, sourdough toast', 20000, 'veg', true, 1],
      ['Quick Bites', 'Peri-Peri Cheese Fries', 'Crispy skin-on fries tossed in house peri-peri dust', 15000, 'veg', true, 2],
      ['Quick Bites', 'Peri-Peri Chicken Wrap', 'Char-grilled chicken, garlic toum, pickled slaw', 22000, 'non_veg', false, 3],
      ['Mains & Pasta', 'Pesto Penne Alfredo', 'Fresh basil pesto, creamy parmesan sauce, garlic bread', 29000, 'veg', true, 1],
      ['Mains & Pasta', 'Classic Margherita Woodfire Pizza', 'San Marzano tomato, fresh mozzarella, basil', 32000, 'veg', true, 2],
      ['Desserts', 'Belgian Chocolate Waffle', 'Crisp waffle with dark chocolate ganache & vanilla scoop', 19000, 'egg', true, 1],
      ['Desserts', 'Tiramisu Jar', 'Espresso-soaked sponge layered with mascarpone cream', 21000, 'egg', true, 2],
    ];

    for (const [cat, name, desc, pricePaise, flag, avail, sort] of menuSeed) {
      await pool.query(
        `INSERT INTO menu_items (tenant_id, category, name, description, price_paise, dietary_flag, is_available, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [tenantId, cat, name, desc, pricePaise, flag, avail, sort]
      );
    }

    console.log('Seeded The Mykonos Cafe successfully:', tenantId);
  }

  const tables = await pool.query<{ table_label: string; table_token: string }>(
    'SELECT table_label, table_token FROM cafe_tables WHERE tenant_id = $1 ORDER BY table_label',
    [tenantId]
  );
  console.log('Active Table QR Tokens:');
  for (const t of tables.rows) {
    console.log(`  ${t.table_label}: /m/${t.table_token}`);
  }
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
