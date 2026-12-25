-- 003: scaffold sessions, answers, artifacts. Portable SQL: TEXT ids/JSON payloads.
CREATE TABLE IF NOT EXISTS scaffold_sessions (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method_id TEXT NOT NULL,
  current_step_key TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_book ON scaffold_sessions(book_id);

CREATE TABLE IF NOT EXISTS scaffold_answers (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES scaffold_sessions(id) ON DELETE CASCADE,
  step_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  answered_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_answers_session_step ON scaffold_answers(session_id, step_key);

CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES scaffold_sessions(id) ON DELETE CASCADE,
  step_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  linked_binder_item_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_artifacts_book ON artifacts(book_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_artifacts_session_step ON artifacts(session_id, step_key);
