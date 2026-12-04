-- Países pedidos por visitantes de fuera de España en /productos.
-- Solo se guarda el país y el total de votos (sin IPs ni datos personales).
CREATE TABLE country_votes (
    country    TEXT PRIMARY KEY,
    votes      BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
