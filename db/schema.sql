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
    allow_cash_pay BOOLEAN NOT NULL DEFAULT TRUE,
    allow_credit_card_pay BOOLEAN NOT NULL DEFAULT TRUE,
    plan_tier VARCHAR(24) NOT NULL DEFAULT 'premium' CHECK (plan_tier IN ('standard', 'premium')),
    theme_preset VARCHAR(32) NOT NULL DEFAULT 'editorial_fudizza' CHECK (theme_preset IN ('editorial_fudizza', 'letterpress', 'sensory_split', 'tasting_slip')),
    custom_domain VARCHAR(255) NOT NULL DEFAULT '',
    gmb_place_id VARCHAR(128) NOT NULL DEFAULT '',
    crm_custom_schema JSONB NOT NULL DEFAULT '["Birthday","Dietary Note"]'::jsonb,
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

CREATE TABLE IF NOT EXISTS table_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    table_id UUID NOT NULL REFERENCES cafe_tables(id) ON DELETE CASCADE,
    status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_table_sessions_one_open
    ON table_sessions(table_id)
    WHERE status = 'open';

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
    table_session_id UUID REFERENCES table_sessions(id) ON DELETE SET NULL,
    order_number INTEGER NOT NULL,
    table_id UUID REFERENCES cafe_tables(id) ON DELETE SET NULL,
    table_label VARCHAR(32) NOT NULL,
    guest_name VARCHAR(64) NOT NULL DEFAULT '',
    guest_phone VARCHAR(32) NOT NULL DEFAULT '',
    items_json JSONB NOT NULL,
    subtotal_paise INTEGER NOT NULL CHECK (subtotal_paise >= 0),
    customer_note VARCHAR(240) NOT NULL DEFAULT '',
    payment_mode VARCHAR(32) NOT NULL CHECK (payment_mode IN ('upi_qr', 'cash', 'credit_card', 'pay_at_counter')),
    payment_status VARCHAR(32) NOT NULL CHECK (payment_status IN ('pending_verify', 'pending_counter', 'pending_cash', 'card_requested', 'card_processing', 'card_failed', 'verified_paid')),
    card_last4 VARCHAR(8) NOT NULL DEFAULT '',
    order_status VARCHAR(32) NOT NULL DEFAULT 'incoming' CHECK (order_status IN ('incoming', 'preparing', 'ready', 'served')),
    idempotency_key VARCHAR(96) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL DEFAULT '',
    phone VARCHAR(32) NOT NULL,
    visit_count INTEGER NOT NULL DEFAULT 1,
    total_spend_paise INTEGER NOT NULL DEFAULT 0,
    custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
    attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
    consent_cafe_offers BOOLEAN NOT NULL DEFAULT FALSE,
    consent_platform_offers BOOLEAN NOT NULL DEFAULT FALSE,
    consent_notice_version VARCHAR(32) NOT NULL DEFAULT '',
    consent_source VARCHAR(32) NOT NULL DEFAULT '',
    consent_recorded_at TIMESTAMPTZ,
    consent_withdrawn_at TIMESTAMPTZ,
    last_visited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, phone)
);

-- Platform-owned Dine Club consents (strictly isolated from Cafe Owner CRM & APIs)
CREATE TABLE IF NOT EXISTS platform_dine_club_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL DEFAULT '',
    source_tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    consent_granted BOOLEAN NOT NULL DEFAULT FALSE,
    consent_notice_version VARCHAR(32) NOT NULL DEFAULT '',
    consent_recorded_at TIMESTAMPTZ,
    consent_withdrawn_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_integrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    provider VARCHAR(48) NOT NULL CHECK (provider IN ('meta_cloud_api', 'google_business')),
    external_account_id VARCHAR(128) NOT NULL DEFAULT '',
    external_label VARCHAR(160) NOT NULL DEFAULT '',
    encrypted_access_token TEXT NOT NULL DEFAULT '',
    meta JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, provider)
);

CREATE TABLE IF NOT EXISTS crm_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    title VARCHAR(160) NOT NULL,
    template_name VARCHAR(128) NOT NULL DEFAULT '',
    offer_message TEXT NOT NULL DEFAULT '',
    attachment_url TEXT NOT NULL DEFAULT '',
    sent_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_tenant ON menu_items(tenant_id, category, sort_order);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_status ON orders(tenant_id, order_status, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(table_session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_cafe_tables_token ON cafe_tables(table_token);
CREATE INDEX IF NOT EXISTS idx_customers_tenant ON customers(tenant_id, last_visited_at DESC);
