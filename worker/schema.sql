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

CREATE TABLE IF NOT EXISTS proposals(
 id TEXT PRIMARY KEY,author TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,
 payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created INTEGER NOT NULL,reviewer TEXT
);

-- A stale review must leave both the live record and the proposal unchanged.
CREATE TRIGGER IF NOT EXISTS approve_private AFTER UPDATE OF status ON proposals
WHEN NEW.kind='private' AND OLD.status='pending' AND NEW.status='approved'
BEGIN
 SELECT CASE WHEN COALESCE((SELECT version FROM private_docs WHERE id=json_extract(NEW.payload,'$.id')),0) != json_extract(NEW.payload,'$.version') THEN RAISE(ABORT,'stale_review') END;
 DELETE FROM private_docs WHERE id=json_extract(NEW.payload,'$.id') AND json_extract(NEW.payload,'$.remove')=1;
 INSERT INTO private_docs(id,title,body,images,category,subcategory,version,updated)
 SELECT json_extract(NEW.payload,'$.id'),json_extract(NEW.payload,'$.title'),json_extract(NEW.payload,'$.body'),json_extract(NEW.payload,'$.images'),json_extract(NEW.payload,'$.category'),json_extract(NEW.payload,'$.subcategory'),json_extract(NEW.payload,'$.version')+1,unixepoch()*1000
 WHERE json_extract(NEW.payload,'$.remove')=0
 ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,images=excluded.images,category=excluded.category,subcategory=excluded.subcategory,version=excluded.version,updated=excluded.updated;
END;
CREATE TRIGGER IF NOT EXISTS approve_vault AFTER UPDATE OF status ON proposals
WHEN NEW.kind='vault' AND OLD.status='pending' AND NEW.status='approved'
BEGIN
 UPDATE vaults SET revision=revision+1,ciphertext=json_extract(NEW.payload,'$.ciphertext')
 WHERE github_id=json_extract(NEW.payload,'$.owner') AND revision=json_extract(NEW.payload,'$.revision');
 SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'stale_review') END;
 UPDATE proposals SET payload='{}' WHERE id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS reject_vault AFTER UPDATE OF status ON proposals
WHEN NEW.kind='vault' AND NEW.status='rejected'
BEGIN
 UPDATE proposals SET payload='{}' WHERE id=NEW.id;
END;
