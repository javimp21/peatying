CREATE TABLE barcode_web_cache (
    code         TEXT PRIMARY KEY,
    found        BOOLEAN NOT NULL,
    product_name TEXT,
    store        TEXT,
    url          TEXT,
    looked_up_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX barcode_web_cache_month_idx ON barcode_web_cache (looked_up_at);
