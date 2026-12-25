import type { Book } from "./book.js";

/**
 * Persistence contract for books. Every method is scoped by `userId`:
 * isolation is a repository contract, not a middleware hope.
 */
export interface BookRepository {
  listByUser(userId: string): Promise<Book[]>;
  findById(userId: string, id: string): Promise<Book | null>;
  save(book: Book): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
}
