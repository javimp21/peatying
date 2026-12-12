-- A successful label review can recover a failed lookup without storing the label or barcode here.
ALTER TABLE page_views ADD COLUMN scanner_label_useful BOOLEAN NOT NULL DEFAULT false;
