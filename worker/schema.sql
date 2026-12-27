CREATE TABLE IF NOT EXISTS sessions (
 id TEXT PRIMARY KEY, secret TEXT NOT NULL, expires INTEGER NOT NULL,
 head TEXT, tree TEXT, prepared TEXT
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
