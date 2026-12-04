-- Buzón de sugerencias: comentarios sobre la web y propuestas de productos para la guía (/productos).
-- Sin IP ni huella: solo el país y, si la persona quiere respuesta, el contacto que ella misma escribe.
CREATE TABLE suggestions (
    id         BIGSERIAL PRIMARY KEY,
    kind       TEXT NOT NULL CHECK (kind IN ('feedback', 'product')),
    page       TEXT,
    message    TEXT NOT NULL,
    product    TEXT,
    store      TEXT,
    url        TEXT,
    contact    TEXT,
    status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed')),
    country    TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_suggestions_status_created ON suggestions (status, created_at DESC);
