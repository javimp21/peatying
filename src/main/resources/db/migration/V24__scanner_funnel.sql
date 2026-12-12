-- NULL distinguishes visits before instrumentation. No product identifiers on visitor rows.
ALTER TABLE page_views
    ADD COLUMN scanner_opened BOOLEAN,
    ADD COLUMN scanner_camera_failed BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN scanner_attempted BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN scanner_camera_useful BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN scanner_manual_useful BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN scanner_unresolved BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN scanner_error BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN scanner_repeated BOOLEAN NOT NULL DEFAULT false;
