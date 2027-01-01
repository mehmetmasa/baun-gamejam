-- External trailers remain in submissions.video. Uploaded videos use a
-- per-version foreign key so a prior version keeps its media after an edit.
CREATE TABLE submission_trailers (
  submission_id INTEGER PRIMARY KEY REFERENCES submissions(id),
  file_id TEXT NOT NULL REFERENCES files(id)
) STRICT;
CREATE INDEX trailers_by_file ON submission_trailers(file_id);
