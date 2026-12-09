ALTER TABLE page_views ADD COLUMN device TEXT CHECK (device IN ('mobile', 'desktop'));
