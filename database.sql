---USERS---
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(10) NOT NULL
        CHECK (role IN ('Admin', 'Staff'))
);

---ITEMS---
CREATE TABLE items (
    item_id SERIAL PRIMARY KEY,
    item_name VARCHAR(100) NOT NULL,
    category VARCHAR(30) NOT NULL
        CHECK (category IN (
            'Food', 'Water', 'Clothing',
            'Hygiene', 'Medical', 'Shelter', 'Other'
        )),
    unit VARCHAR(30) NOT NULL,
    UNIQUE (item_name, unit)
);

CREATE UNIQUE INDEX items_name_unit_unique
ON items (LOWER(item_name), LOWER(unit));

---DONATIONS---
CREATE TABLE donations (
    donation_id SERIAL PRIMARY KEY,
    item_id INT NOT NULL REFERENCES items(item_id),
    donation_date DATE NOT NULL DEFAULT CURRENT_DATE,
    donor VARCHAR(150) NOT NULL,
    quantity NUMERIC(14,6) NOT NULL CHECK (quantity > 0),
    expiry_date DATE,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

---DISTRIBUTIONS---
CREATE TABLE distributions (
    distribution_id SERIAL PRIMARY KEY,
    item_id INT NOT NULL REFERENCES items(item_id),
    distribution_date DATE NOT NULL DEFAULT CURRENT_DATE,
    location VARCHAR(150) NOT NULL,
    recipient VARCHAR(150) NOT NULL,
    quantity NUMERIC(14,6) NOT NULL CHECK (quantity > 0),
    households INT NOT NULL DEFAULT 1
        CHECK (households >= 0),
    status VARCHAR(10) NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'Claimed')),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

---ACTIVITY LOGS---
CREATE TABLE activity_logs (
    log_id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL,
    action VARCHAR(100) NOT NULL,
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

---SETTINGS---
CREATE TABLE settings (
    setting_id INT PRIMARY KEY CHECK (setting_id = 1),
    low_stock_level NUMERIC NOT NULL DEFAULT 20
        CHECK (low_stock_level >= 0)
);

INSERT INTO settings (setting_id, low_stock_level)
VALUES (1, 20);


---VIEWS INVENTORY---

CREATE VIEW inventory AS
SELECT
    i.item_id,
    i.item_name,
    i.category,
    i.unit,
    COALESCE(d.received, 0) AS total_received,
    COALESCE(s.distributed, 0) AS total_distributed,
    COALESCE(d.received, 0) -
    COALESCE(s.distributed, 0) AS current_stock,
    d.earliest_expiry
FROM items i
LEFT JOIN (
    SELECT
        item_id,
        SUM(quantity) AS received,
        MIN(expiry_date) AS earliest_expiry
    FROM donations
    GROUP BY item_id
) d ON i.item_id = d.item_id
LEFT JOIN (
    SELECT
        item_id,
        SUM(quantity) AS distributed
    FROM distributions
    GROUP BY item_id
) s ON i.item_id = s.item_id;

---UNCLAIMED RELIEF VIEW---
CREATE VIEW unclaimed_relief AS
SELECT
    d.distribution_id,
    d.distribution_date,
    d.recipient,
    d.location,
    i.item_name,
    d.quantity,
    i.unit,
    d.status
FROM distributions d
JOIN items i ON d.item_id = i.item_id
WHERE d.status = 'Pending';

---STOCK ALERTS VIEW---
CREATE VIEW stock_alerts AS
SELECT
    i.*,
    CASE
        WHEN current_stock <= 0
            THEN 'Out of stock'
        WHEN earliest_expiry <= CURRENT_DATE + 30
            THEN 'Expiring / expired'
        WHEN current_stock <= s.low_stock_level
            THEN 'Low stock'
        ELSE 'In stock'
    END AS stock_status
FROM inventory i
CROSS JOIN settings s;

---CHECK DATABASE---
SELECT * FROM users;
SELECT * FROM items;
SELECT * FROM donations;
SELECT * FROM distributions;
SELECT * FROM activity_logs;
SELECT * FROM settings;

---CHECK VIEWS---
SELECT * FROM inventory;
SELECT * FROM unclaimed_relief;
SELECT * FROM stock_alerts;
