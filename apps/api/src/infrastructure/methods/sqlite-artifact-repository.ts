import type { DatabaseSync } from "node:sqlite";
import type { Artifact } from "../../domain/methods/types.js";
import type { ArtifactRepository } from "../../domain/methods/ports.js";

interface ArtifactRow {
  id: string;
  book_id: string;
  user_id: string;
  session_id: string;
  step_key: string;
  kind: string;
  payload_json: string;
  linked_binder_item_id: string | null;
}

/** SQLite adapter for artifacts; one row per (session, step). */
export class SqliteArtifactRepository implements ArtifactRepository {
  constructor(private readonly db: DatabaseSync) {}

  async save(artifact: Artifact, sessionId: string): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO artifacts (id, book_id, user_id, session_id, step_key, kind, payload_json, linked_binder_item_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(session_id, step_key) DO UPDATE SET
           id = excluded.id,
           kind = excluded.kind,
           payload_json = excluded.payload_json,
           linked_binder_item_id = excluded.linked_binder_item_id`,
      )
      .run(
        artifact.id,
        artifact.bookId,
        artifact.userId,
        sessionId,
        artifact.methodStepKey,
        artifact.kind,
        JSON.stringify(artifact.payload),
        artifact.linkedBinderItemId ?? null,
      );
  }

  async listByBook(userId: string, bookId: string): Promise<Artifact[]> {
    // SAFETY: rows come from our own schema (003-methods.sql).
    const rows = this.db
      .prepare("SELECT * FROM artifacts WHERE user_id = ? AND book_id = ? ORDER BY rowid")
      .all(userId, bookId) as unknown as ArtifactRow[];
    return rows.map((row) => ({
      id: row.id,
      bookId: row.book_id,
      userId: row.user_id,
      methodStepKey: row.step_key,
      kind: row.kind,
      payload: JSON.parse(row.payload_json) as unknown,
      linkedBinderItemId: row.linked_binder_item_id ?? undefined,
    }));
  }
}
