-- Version 1.0 created jam_settings in the teams module. On a new installation
-- that module has not run yet. Rebuild once to allow a custom-only idea card.
CREATE TABLE IF NOT EXISTS jam_settings (
  event_id TEXT PRIMARY KEY, theme TEXT, teamCount INTEGER, programmers INTEGER, designers INTEGER,
  concepts INTEGER, colors INTEGER, sentences INTEGER, ideaDeadline INTEGER
);
CREATE TABLE jam_settings_with_prompts (
  event_id TEXT PRIMARY KEY REFERENCES events(id),
  theme TEXT NOT NULL DEFAULT '',
  teamCount INTEGER NOT NULL CHECK(teamCount BETWEEN 1 AND 100),
  programmers INTEGER NOT NULL CHECK(programmers >= 0),
  designers INTEGER NOT NULL CHECK(designers >= 0),
  concepts INTEGER NOT NULL CHECK(concepts BETWEEN 0 AND 6),
  colors INTEGER NOT NULL CHECK(colors BETWEEN 0 AND 6),
  sentences INTEGER NOT NULL CHECK(sentences BETWEEN 0 AND 6),
  ideaDeadline INTEGER,
  prompts TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(prompts) AND json_type(prompts)='array'
    AND json_array_length(prompts)<=6),
  CHECK(programmers+designers BETWEEN 1 AND 20),
  CHECK(concepts+colors+sentences+json_array_length(prompts)>0)
) STRICT;
INSERT INTO jam_settings_with_prompts(event_id,theme,teamCount,programmers,designers,concepts,colors,sentences,ideaDeadline)
  SELECT event_id,theme,teamCount,programmers,designers,concepts,colors,sentences,ideaDeadline FROM jam_settings;
DROP TABLE jam_settings;
ALTER TABLE jam_settings_with_prompts RENAME TO jam_settings;
