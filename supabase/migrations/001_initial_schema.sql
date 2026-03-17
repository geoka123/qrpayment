-- ===========================================
-- SwiftPay Database Schema
-- ===========================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================
-- STATUS VALUES (using VARCHAR for compatibility)
-- =====================
-- order_status: 'open', 'partially_paid', 'paid', 'cancelled'
-- payment_status: 'pending', 'processing', 'completed', 'failed', 'refunded'
-- payment_method: 'card', 'digital_wallet', 'bank_transfer'
-- invoice_type: 'client', 'restaurant'
-- table_status: 'available', 'occupied', 'reserved'

-- =====================
-- TABLES
-- =====================

-- Restaurants
CREATE TABLE restaurants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    address TEXT,
    phone VARCHAR(50),
    email VARCHAR(255),
    tax_id VARCHAR(100),
    currency VARCHAR(3) DEFAULT 'EUR',
    logo_url TEXT,
    settings JSONB DEFAULT '{}',
    pda_system_id VARCHAR(255),       -- External PDA system identifier
    pda_api_endpoint TEXT,            -- PDA system API URL
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Restaurant tables
CREATE TABLE tables (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    table_number VARCHAR(50) NOT NULL,
    table_label VARCHAR(100),          -- Display name e.g. "Patio Table 3"
    qr_code VARCHAR(255) UNIQUE NOT NULL, -- Unique QR identifier
    capacity INT DEFAULT 4,
    status VARCHAR(20) DEFAULT 'available',
    pda_table_id VARCHAR(255),         -- PDA system table identifier
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(restaurant_id, table_number)
);

-- Orders synced from PDA
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    table_id UUID NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    pda_order_id VARCHAR(255),         -- PDA system order identifier
    status VARCHAR(20) DEFAULT 'open',
    total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    remaining_amount DECIMAL(10, 2) GENERATED ALWAYS AS (total_amount - paid_amount) STORED,
    tip_amount DECIMAL(10, 2) DEFAULT 0,
    tax_amount DECIMAL(10, 2) DEFAULT 0,
    currency VARCHAR(3) DEFAULT 'EUR',
    guest_count INT DEFAULT 1,
    notes TEXT,
    pda_synced_at TIMESTAMPTZ,        -- Last sync with PDA
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Order line items (synced from PDA)
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    pda_item_id VARCHAR(255),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    quantity INT NOT NULL DEFAULT 1,
    unit_price DECIMAL(10, 2) NOT NULL,
    total_price DECIMAL(10, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
    category VARCHAR(100),            -- e.g., 'food', 'beverage', 'dessert'
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Payments
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    amount DECIMAL(10, 2) NOT NULL,
    tip_amount DECIMAL(10, 2) DEFAULT 0,
    total_charged DECIMAL(10, 2) NOT NULL, -- amount + tip
    payment_method VARCHAR(20) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    payer_name VARCHAR(255),
    payer_email VARCHAR(255),
    stripe_payment_intent_id VARCHAR(255),
    stripe_client_secret VARCHAR(255),
    is_full_payment BOOLEAN DEFAULT FALSE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Invoices
CREATE TABLE invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    invoice_number VARCHAR(100) UNIQUE NOT NULL,
    invoice_type VARCHAR(20) NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    tax_amount DECIMAL(10, 2) DEFAULT 0,
    tip_amount DECIMAL(10, 2) DEFAULT 0,
    total_amount DECIMAL(10, 2) NOT NULL,
    payer_name VARCHAR(255),
    payer_email VARCHAR(255),
    restaurant_name VARCHAR(255),
    restaurant_address TEXT,
    restaurant_tax_id VARCHAR(100),
    line_items JSONB DEFAULT '[]',     -- Snapshot of order items
    issued_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Payment notifications (signals sent to restaurant system)
CREATE TABLE payment_notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    notification_type VARCHAR(50) NOT NULL,  -- 'payment_completed', 'order_paid', etc.
    payload JSONB DEFAULT '{}',
    delivered BOOLEAN DEFAULT FALSE,
    delivered_at TIMESTAMPTZ,
    retry_count INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================
-- INDEXES
-- =====================

CREATE INDEX idx_tables_restaurant ON tables(restaurant_id);
CREATE INDEX idx_tables_qr_code ON tables(qr_code);
CREATE INDEX idx_orders_table ON orders(table_id);
CREATE INDEX idx_orders_restaurant ON orders(restaurant_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_pda_order_id ON orders(pda_order_id);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_payments_order ON payments(order_id);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_invoices_payment ON invoices(payment_id);
CREATE INDEX idx_invoices_order ON invoices(order_id);
CREATE INDEX idx_invoices_number ON invoices(invoice_number);
CREATE INDEX idx_notifications_order ON payment_notifications(order_id);
CREATE INDEX idx_notifications_delivered ON payment_notifications(delivered);

-- =====================
-- FUNCTIONS
-- =====================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER trg_restaurants_updated
    BEFORE UPDATE ON restaurants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_tables_updated
    BEFORE UPDATE ON tables
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_orders_updated
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_payments_updated
    BEFORE UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Function to update order paid_amount when payment completes
CREATE OR REPLACE FUNCTION update_order_paid_amount()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'completed' AND (OLD.status IS NULL OR OLD.status != 'completed') THEN
        UPDATE orders
        SET paid_amount = paid_amount + NEW.amount,
            tip_amount = tip_amount + COALESCE(NEW.tip_amount, 0),
            status = CASE
                WHEN (paid_amount + NEW.amount) >= total_amount THEN 'paid'
                ELSE 'partially_paid'
            END
        WHERE id = NEW.order_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payment_completed
    AFTER INSERT OR UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION update_order_paid_amount();

-- Function to generate invoice number
CREATE OR REPLACE FUNCTION generate_invoice_number()
RETURNS TRIGGER AS $$
DECLARE
    seq_num INT;
BEGIN
    IF NEW.invoice_number IS NULL OR NEW.invoice_number = '' THEN
        SELECT COUNT(*) + 1 INTO seq_num FROM invoices WHERE restaurant_id = NEW.restaurant_id;
        NEW.invoice_number := 'INV-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(seq_num::TEXT, 5, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_invoice_number
    BEFORE INSERT ON invoices
    FOR EACH ROW EXECUTE FUNCTION generate_invoice_number();

-- =====================
-- SEED DATA (Demo Restaurant)
-- =====================

INSERT INTO restaurants (id, name, address, phone, email, tax_id, currency, pda_system_id)
VALUES (
    'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    'Taverna Greco',
    '123 Mediterranean Ave, Athens, Greece',
    '+30 210 1234567',
    'info@tavernagreco.com',
    'EL123456789',
    'EUR',
    'PDA-001'
);

-- Create tables for demo restaurant
INSERT INTO tables (id, restaurant_id, table_number, table_label, qr_code, capacity, pda_table_id) VALUES
('b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a01', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '1', 'Main Hall - Table 1', 'TG-T001', 4, 'PDA-T001'),
('b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a02', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '2', 'Main Hall - Table 2', 'TG-T002', 2, 'PDA-T002'),
('b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a03', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '3', 'Patio - Table 3', 'TG-T003', 6, 'PDA-T003'),
('b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a04', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '4', 'Patio - Table 4', 'TG-T004', 4, 'PDA-T004'),
('b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a05', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '5', 'VIP Room - Table 5', 'TG-T005', 8, 'PDA-T005');

-- Create demo active orders
INSERT INTO orders (id, table_id, restaurant_id, pda_order_id, status, total_amount, tax_amount, guest_count, pda_synced_at) VALUES
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a01', 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a01', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'PDA-ORD-001', 'open', 87.50, 16.63, 3, NOW()),
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a02', 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a03', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'PDA-ORD-002', 'open', 124.00, 23.56, 5, NOW());

-- Order items for Table 1
INSERT INTO order_items (order_id, pda_item_id, name, description, quantity, unit_price, category) VALUES
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a01', 'PI-001', 'Greek Salad', 'Fresh tomatoes, cucumber, olives, feta', 2, 12.50, 'food'),
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a01', 'PI-002', 'Moussaka', 'Traditional layered eggplant dish', 1, 16.00, 'food'),
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a01', 'PI-003', 'Grilled Sea Bass', 'Fresh catch of the day', 1, 24.00, 'food'),
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a01', 'PI-004', 'House Wine (500ml)', 'Local red wine', 1, 15.00, 'beverage'),
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a01', 'PI-005', 'Sparkling Water', '750ml bottle', 2, 3.50, 'beverage');

-- Order items for Table 3
INSERT INTO order_items (order_id, pda_item_id, name, description, quantity, unit_price, category) VALUES
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a02', 'PI-006', 'Mezze Platter', 'Assorted dips and bread', 2, 18.00, 'food'),
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a02', 'PI-007', 'Lamb Chops', 'Grilled with herbs', 3, 22.00, 'food'),
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a02', 'PI-008', 'Baklava', 'Honey and walnut pastry', 4, 7.00, 'dessert'),
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a02', 'PI-009', 'Ouzo', 'Traditional anise spirit', 2, 6.00, 'beverage');
