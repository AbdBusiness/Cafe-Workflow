import { query } from './db';

export type PlanTier = 'standard' | 'premium';
export type ThemePreset = 'editorial_fudizza' | 'letterpress' | 'sensory_split' | 'tasting_slip';

export interface TenantProfile {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  address: string;
  hours: string;
  google_maps_url: string;
  google_reviews_url: string;
  google_rating: string;
  external_website_url: string;
  logo_url: string;
  cover_url: string;
  upi_vpa: string;
  upi_merchant_name: string;
  static_qr_data_url: string;
  allow_counter_pay: boolean;
  allow_upi_pay: boolean;
  allow_cash_pay: boolean;
  allow_credit_card_pay: boolean;
  plan_tier: PlanTier;
  theme_preset: ThemePreset;
  custom_domain: string;
  gmb_place_id: string;
  crm_custom_schema: string[];
}

export const TENANT_SELECT_COLUMNS = `
  id, slug, name, tagline, address, hours, google_maps_url,
  google_reviews_url, google_rating, external_website_url,
  logo_url, cover_url, upi_vpa, upi_merchant_name,
  static_qr_data_url, allow_counter_pay, allow_upi_pay,
  allow_cash_pay, allow_credit_card_pay, plan_tier, theme_preset,
  custom_domain, gmb_place_id, crm_custom_schema
`;

export interface MenuItemRow {
  id: string;
  tenant_id: string;
  category: string;
  name: string;
  description: string;
  price_paise: number;
  dietary_flag: 'veg' | 'non_veg' | 'egg';
  image_url: string;
  is_available: boolean;
  sort_order: number;
}

export interface TableRow {
  id: string;
  tenant_id: string;
  table_label: string;
  table_token: string;
  is_active: boolean;
}

export async function getPrimaryTenant(): Promise<TenantProfile | null> {
  const rows = await query<TenantProfile>(
    `SELECT ${TENANT_SELECT_COLUMNS}
     FROM tenants
     ORDER BY created_at ASC
     LIMIT 1`
  );
  return rows[0] ?? null;
}

export async function getTenantMenu(tenantId: string): Promise<MenuItemRow[]> {
  return query<MenuItemRow>(
    `SELECT id, tenant_id, category, name, description, price_paise, dietary_flag, image_url, is_available, sort_order
     FROM menu_items
     WHERE tenant_id = $1
     ORDER BY category ASC, sort_order ASC, name ASC`,
    [tenantId]
  );
}

export async function resolveTableByToken(token: string): Promise<{
  table: TableRow;
  tenant: TenantProfile;
} | null> {
  const rows = await query<TableRow>(
    `SELECT id, tenant_id, table_label, table_token, is_active
     FROM cafe_tables
     WHERE table_token = $1 AND is_active = TRUE
     LIMIT 1`,
    [token]
  );
  if (!rows[0]) return null;
  const tenants = await query<TenantProfile>(
    `SELECT ${TENANT_SELECT_COLUMNS}
     FROM tenants
     WHERE id = $1`,
    [rows[0].tenant_id]
  );
  if (!tenants[0]) return null;
  return { table: rows[0], tenant: tenants[0] };
}
