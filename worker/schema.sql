CREATE TABLE IF NOT EXISTS sessions (
 id TEXT PRIMARY KEY, secret TEXT NOT NULL, expires INTEGER NOT NULL,
 head TEXT, tree TEXT, prepared TEXT
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS private_docs (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, images TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT 'Umum', subcategory TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS vaults (
 github_id INTEGER PRIMARY KEY,
 revision INTEGER NOT NULL,
 ciphertext TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
 email TEXT PRIMARY KEY, subject TEXT UNIQUE, role TEXT NOT NULL CHECK(role IN ('reader','editor','admin')),
 generation TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS team_sessions (
 id TEXT PRIMARY KEY, subject TEXT NOT NULL, generation TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS team_drafts (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
 category TEXT NOT NULL, url TEXT NOT NULL, author TEXT NOT NULL, version INTEGER NOT NULL,
 shared INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
);
