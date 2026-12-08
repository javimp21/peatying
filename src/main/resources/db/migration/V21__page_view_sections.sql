ALTER TABLE page_views ADD COLUMN entry_section TEXT CHECK (entry_section IN ('chat', 'productos', 'temas', 'other'));
ALTER TABLE page_views ADD COLUMN saw_chat      BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE page_views ADD COLUMN saw_shop      BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE page_views ADD COLUMN saw_topics    BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE page_views ADD COLUMN used_shop     BOOLEAN NOT NULL DEFAULT false;
