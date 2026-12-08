CREATE TABLE barcode_scans (
    id           BIGSERIAL PRIMARY KEY,
    code         TEXT NOT NULL,
    source       TEXT NOT NULL CHECK (source IN ('catalog', 'lookup')),
    verdict      TEXT NOT NULL CHECK (verdict IN ('in_catalog', 'clean_candidate', 'avoid', 'unknown', 'not_found')),
    product_name TEXT,
    brand        TEXT,
    store        TEXT,
    country      TEXT,
    scanned_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_barcode_scans_code ON barcode_scans (code);
CREATE INDEX idx_barcode_scans_at ON barcode_scans (scanned_at DESC);
