import type { DatabaseSync } from "node:sqlite";
import { Book, type BookStatus } from "../../domain/books/book.js";
import type { BookRepository } from "../../domain/books/ports.js";

interface BookRow {
  id: string;
  user_id: string;
  title: string;
  synopsis: string | null;
  method_id: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

function toBook(row: BookRow): Book {
  return Book.restore({
    id: row.id,
    userId: row.user_id,
    title: row.title,
    synopsis: row.synopsis,
    methodId: row.method_id,
    status: row.status as BookStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    now: new Date(row.updated_at),
  });
}

/**
 * SQLite adapter for the BookRepository port. Portable SQL only; every
 * statement is scoped by user_id.
 */
export class SqliteBookRepository implements BookRepository {
  constructor(private readonly db: DatabaseSync) {}

  async listByUser(userId: string): Promise<Book[]> {
    // SAFETY: rows come from our own schema (002-books.sql).
    const rows = this.db
      .prepare("SELECT * FROM books WHERE user_id = ? ORDER BY created_at, id")
      .all(userId) as unknown as BookRow[];
    return rows.map(toBook);
  }

  async findById(userId: string, id: string): Promise<Book | null> {
    // SAFETY: rows come from our own schema (002-books.sql).
    const row = this.db
      .prepare("SELECT * FROM books WHERE user_id = ? AND id = ?")
      .get(userId, id) as unknown as BookRow | undefined;
    return row ? toBook(row) : null;
  }

  async save(book: Book): Promise<void> {
    const json = book.toJSON();
    this.db
      .prepare(
        `INSERT INTO books (id, user_id, title, synopsis, method_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           synopsis = excluded.synopsis,
           method_id = excluded.method_id,
           status = excluded.status,
           updated_at = excluded.updated_at`,
      )
      .run(
        json.id,
        json.userId,
        json.title,
        json.synopsis,
        json.methodId,
        json.status,
        json.createdAt,
        json.updatedAt,
      );
  }

  async delete(userId: string, id: string): Promise<void> {
    this.db.prepare("DELETE FROM books WHERE user_id = ? AND id = ?").run(userId, id);
  }
}
