-- 004: binder tree. Portable SQL: TEXT ids, boolean-derived ordering key.
CREATE TABLE IF NOT EXISTS binder_items (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES binder_items(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  order_pos INTEGER NOT NULL,
  source_artifact_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_binder_book_parent ON binder_items(book_id, parent_id);
CREATE INDEX IF NOT EXISTS idx_binder_user ON binder_items(user_id);
