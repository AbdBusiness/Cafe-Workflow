CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(128) NOT NULL,
    tagline VARCHAR(255) NOT NULL DEFAULT '',
    address VARCHAR(255) NOT NULL DEFAULT '',
    hours VARCHAR(128) NOT NULL DEFAULT '10:00 AM - 11:00 PM',
    google_maps_url TEXT NOT NULL DEFAULT '',
    google_reviews_url TEXT NOT NULL DEFAULT '',
    google_rating VARCHAR(16) NOT NULL DEFAULT '4.6',
    external_website_url TEXT NOT NULL DEFAULT '',
    logo_url TEXT NOT NULL DEFAULT '',
    cover_url TEXT NOT NULL DEFAULT '',
    upi_vpa VARCHAR(128) NOT NULL DEFAULT '',
    upi_merchant_name VARCHAR(128) NOT NULL DEFAULT '',
    static_qr_data_url TEXT NOT NULL DEFAULT '',
    allow_counter_pay BOOLEAN NOT NULL DEFAULT TRUE,
    allow_upi_pay BOOLEAN NOT NULL DEFAULT TRUE,
    next_order_number INTEGER NOT NULL DEFAULT 101,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS owner_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    email VARCHAR(160) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_pins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    label VARCHAR(64) NOT NULL DEFAULT 'Kitchen Display',
    pin_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cafe_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    table_label VARCHAR(32) NOT NULL,
    table_token VARCHAR(96) UNIQUE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, table_label)
);

CREATE TABLE IF NOT EXISTS menu_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    category VARCHAR(64) NOT NULL,
    name VARCHAR(128) NOT NULL,
    description VARCHAR(255) NOT NULL DEFAULT '',
    price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
    dietary_flag VARCHAR(16) NOT NULL DEFAULT 'veg' CHECK (dietary_flag IN ('veg', 'non_veg', 'egg')),
    image_url TEXT NOT NULL DEFAULT '',
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    order_number INTEGER NOT NULL,
    table_id UUID REFERENCES cafe_tables(id) ON DELETE SET NULL,
    table_label VARCHAR(32) NOT NULL,
    items_json JSONB NOT NULL,
    subtotal_paise INTEGER NOT NULL CHECK (subtotal_paise >= 0),
    customer_note VARCHAR(240) NOT NULL DEFAULT '',
    payment_mode VARCHAR(32) NOT NULL CHECK (payment_mode IN ('upi_qr', 'pay_at_counter')),
    payment_status VARCHAR(32) NOT NULL CHECK (payment_status IN ('pending_verify', 'pending_counter', 'verified_paid')),
    order_status VARCHAR(32) NOT NULL DEFAULT 'incoming' CHECK (order_status IN ('incoming', 'preparing', 'ready', 'served')),
    idempotency_key VARCHAR(96) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_menu_items_tenant ON menu_items(tenant_id, category, sort_order);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_status ON orders(tenant_id, order_status, created_at);
CREATE INDEX IF NOT EXISTS idx_cafe_tables_token ON cafe_tables(table_token);
