CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  avatar INTEGER NOT NULL DEFAULT 1 CHECK(avatar BETWEEN 1 AND 8),
  admin INTEGER NOT NULL DEFAULT 0 CHECK(admin IN (0,1)),
  verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)), created_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL,
  deadline TEXT NOT NULL, place TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('draft','published','archived')),
  phase TEXT NOT NULL CHECK(phase IN ('application','camp','jam','results')),
  config TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(config)),
  CHECK(start<=end AND deadline<=start)
) STRICT;
CREATE TABLE IF NOT EXISTS roles (
  event_id TEXT NOT NULL REFERENCES events(id), user_id INTEGER NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK(role IN ('aday','katilimci','egitmen','yardimci','juri','organizator')),
  PRIMARY KEY(event_id,user_id,role)
) STRICT;
CREATE INDEX IF NOT EXISTS roles_for_user ON roles(user_id,event_id);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id),
  user_id INTEGER REFERENCES users(id), action TEXT NOT NULL,
  detail TEXT NOT NULL, created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS audit_for_event ON audit_log(event_id,created_at DESC);
