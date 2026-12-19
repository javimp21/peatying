-- Speeds up /panel funnel and RetentionJob lookups by visitor and creation timestamp.
CREATE INDEX IF NOT EXISTS idx_conversations_visitor_created ON conversations (visitor_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_conversations_created_at ON conversations (created_at);

-- Anonymous daily counter for voice transcriptions (keeps no audio, text, or IP).
CREATE TABLE IF NOT EXISTS voice_usage (
    day DATE PRIMARY KEY,
    transcriptions INTEGER NOT NULL DEFAULT 0
);
