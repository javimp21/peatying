-- Existing messages have no cache breakdown. Leave those fields unknown, not zero.
ALTER TABLE chat_messages
    ADD COLUMN cache_read_tokens INTEGER,
    ADD COLUMN cache_write_tokens INTEGER,
    ADD COLUMN answer_model TEXT,
    ADD COLUMN answer_cost_usd DOUBLE PRECISION;

-- One row per paid operation, independent of restarts and visitor identifiers.
CREATE TABLE request_budgets (
    operation TEXT PRIMARY KEY,
    period_start DATE NOT NULL,
    requests INTEGER NOT NULL CHECK (requests > 0)
);
INSERT INTO request_budgets (operation, period_start, requests)
SELECT 'barcode_web', date_trunc('month', now() AT TIME ZONE 'UTC')::date, count(*)
FROM barcode_web_cache
WHERE looked_up_at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
HAVING count(*) > 0;
