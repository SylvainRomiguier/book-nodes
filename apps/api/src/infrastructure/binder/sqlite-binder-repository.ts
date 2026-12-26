import type { DatabaseSync } from "node:sqlite";
import { BinderItem, type BinderItemKind } from "../../domain/binder/binder-item.js";
import type { BinderRepository } from "../../domain/binder/ports.js";

interface BinderRow {
  id: string;
  book_id: string;
  user_id: string;
  parent_id: string | null;
  kind: string;
  title: string;
  content: string | null;
  order_pos: number;
  source_artifact_id: string | null;
  created_at: string;
  updated_at: string;
}

function toItem(row: BinderRow): BinderItem {
  return BinderItem.restore({
    id: row.id,
    bookId: row.book_id,
    userId: row.user_id,
    parentId: row.parent_id,
    kind: row.kind as BinderItemKind,
    title: row.title,
    content: row.content,
    order: row.order_pos,
    sourceArtifactId: row.source_artifact_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

/** SQLite adapter for the binder tree; every statement is scoped by user_id. */
export class SqliteBinderRepository implements BinderRepository {
  constructor(private readonly db: DatabaseSync) {}

  async listByBook(userId: string, bookId: string): Promise<BinderItem[]> {
    // SAFETY: rows come from our own schema (004-binder.sql).
    const rows = this.db
      .prepare(
        "SELECT * FROM binder_items WHERE user_id = ? AND book_id = ? ORDER BY (parent_id IS NOT NULL), parent_id, order_pos, id",
      )
      .all(userId, bookId) as unknown as BinderRow[];
    return rows.map(toItem);
  }

  async findById(userId: string, id: string): Promise<BinderItem | null> {
    // SAFETY: rows come from our own schema (004-binder.sql).
    const row = this.db
      .prepare("SELECT * FROM binder_items WHERE user_id = ? AND id = ?")
      .get(userId, id) as unknown as BinderRow | undefined;
    return row ? toItem(row) : null;
  }

  async save(item: BinderItem): Promise<void> {
    const json = {
      id: item.id,
      bookId: item.bookId,
      userId: item.userId,
      parentId: item.parentId,
      kind: item.kind,
      title: item.title,
      content: item.content,
      order: item.order,
      sourceArtifactId: item.sourceArtifactId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
    this.db
      .prepare(
        `INSERT INTO binder_items (id, book_id, user_id, parent_id, kind, title, content, order_pos, source_artifact_id, created_at, updated_at)
         VALUES (@id, @bookId, @userId, @parentId, @kind, @title, @content, @order, @sourceArtifactId, @createdAt, @updatedAt)
         ON CONFLICT(id) DO UPDATE SET
           parent_id = excluded.parent_id,
           kind = excluded.kind,
           title = excluded.title,
           content = excluded.content,
           order_pos = excluded.order_pos,
           source_artifact_id = excluded.source_artifact_id,
           updated_at = excluded.updated_at`,
      )
      .run(json);
  }

  async delete(userId: string, id: string): Promise<void> {
    this.db.prepare("DELETE FROM binder_items WHERE user_id = ? AND id = ?").run(userId, id);
  }
}
