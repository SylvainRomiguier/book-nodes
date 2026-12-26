import type { Book } from "../../src/domain/books/book.js";
import type { BookRepository } from "../../src/domain/books/ports.js";
import { BookNotFoundError } from "../../src/domain/books/errors.js";

/** In-memory book repository for unit tests; scopes every access by userId. */
export class InMemoryBookRepository implements BookRepository {
  readonly books = new Map<string, Map<string, Book>>();

  #byUser(userId: string): Map<string, Book> {
    let inner = this.books.get(userId);
    if (!inner) {
      inner = new Map();
      this.books.set(userId, inner);
    }
    return inner;
  }

  async listByUser(userId: string): Promise<Book[]> {
    return [...this.#byUser(userId).values()];
  }

  async findById(userId: string, id: string): Promise<Book | null> {
    return this.#byUser(userId).get(id) ?? null;
  }

  async save(book: Book): Promise<void> {
    this.#byUser(book.userId).set(book.id, book);
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!this.#byUser(userId).delete(id)) throw new BookNotFoundError();
  }
}
