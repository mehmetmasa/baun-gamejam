-- Earlier installations created applications from the admissions module.
-- Bootstrap its original schema before adding the submission revision.
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id), user_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL, student_no TEXT NOT NULL, phone TEXT NOT NULL, faculty TEXT NOT NULL, department TEXT NOT NULL,
  year INTEGER NOT NULL CHECK(year BETWEEN 0 AND 6), gpa REAL NOT NULL CHECK(gpa BETWEEN 0 AND 4),
  track TEXT NOT NULL CHECK(track IN ('programmer','designer')), transcript TEXT REFERENCES files(id) ON DELETE SET NULL,
  github TEXT NOT NULL DEFAULT '', portfolio TEXT NOT NULL DEFAULT '', experience TEXT NOT NULL DEFAULT '',
  tools TEXT NOT NULL DEFAULT '', motivation TEXT NOT NULL DEFAULT '', extras TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(extras)),
  status TEXT NOT NULL DEFAULT 'sent' CHECK(status IN ('sent','invited','accepted','waitlist','rejected','declined','expired')),
  reason TEXT NOT NULL DEFAULT '', verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)),
  submitted_at INTEGER NOT NULL, expires_at INTEGER,
  UNIQUE(event_id,user_id), UNIQUE(event_id,student_no)
) STRICT;
ALTER TABLE applications ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0);

CREATE TABLE IF NOT EXISTS admission_memberships (
  application_id INTEGER PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
  activation_hash TEXT UNIQUE CHECK(activation_hash IS NULL OR length(activation_hash)=64),
  created_at INTEGER NOT NULL, activated_at INTEGER,
  CHECK(activated_at IS NULL OR activation_hash IS NULL)
) STRICT;
-- Older invitations remain available through authenticated status pages.
INSERT OR IGNORE INTO admission_memberships(application_id,created_at)
  SELECT id,unixepoch()*1000 FROM applications WHERE status='invited';
