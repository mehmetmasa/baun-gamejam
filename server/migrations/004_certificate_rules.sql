-- Earlier installations created certificate_settings in the documents module.
-- On first startup, migrations run before any module installs its tables.
CREATE TABLE IF NOT EXISTS certificate_settings(
  event_id TEXT PRIMARY KEY REFERENCES events(id),
  minimum INTEGER CHECK(minimum BETWEEN 0 AND 100),
  automatic INTEGER NOT NULL CHECK(automatic IN (0,1)),
  templates TEXT NOT NULL CHECK(json_valid(templates))
);
ALTER TABLE certificate_settings ADD COLUMN instructor_minimum INTEGER NOT NULL DEFAULT 100
  CHECK(instructor_minimum BETWEEN 1 AND 100);
ALTER TABLE certificate_settings ADD COLUMN assistant_minimum INTEGER NOT NULL DEFAULT 100
  CHECK(assistant_minimum BETWEEN 1 AND 100);
ALTER TABLE certificate_settings ADD COLUMN jury_minimum INTEGER NOT NULL DEFAULT 100
  CHECK(jury_minimum BETWEEN 1 AND 100);
