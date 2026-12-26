import type { Clock } from "../../domain/identity/ports.js";
import type { BookStatus } from "../../domain/books/book.js";
import { Book } from "../../domain/books/book.js";
import { BookNotFoundError } from "../../domain/books/errors.js";
import type { BookRepository } from "../../domain/books/ports.js";

export class CreateBook {
  constructor(
    private readonly books: BookRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    title: string;
    synopsis?: string | null;
    methodId?: string | null;
  }): Promise<Book> {
    const book = Book.create({
      userId: input.userId,
      title: input.title,
      synopsis: input.synopsis,
      methodId: input.methodId,
      now: this.clock.now(),
    });
    await this.books.save(book);
    return book;
  }
}

export class ListBooks {
  constructor(private readonly books: BookRepository) {}

  async execute(userId: string): Promise<Book[]> {
    return this.books.listByUser(userId);
  }
}

export class GetBook {
  constructor(private readonly books: BookRepository) {}

  async execute(userId: string, bookId: string): Promise<Book> {
    const book = await this.books.findById(userId, bookId);
    if (book === null) throw new BookNotFoundError();
    return book;
  }
}

export class UpdateBook {
  constructor(
    private readonly books: BookRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    bookId: string;
    title?: string;
    synopsis?: string | null;
    methodId?: string | null;
    status?: BookStatus;
  }): Promise<Book> {
    const book = await this.books.findById(input.userId, input.bookId);
    if (book === null) throw new BookNotFoundError();
    const now = this.clock.now();
    if (input.title !== undefined) book.setTitle(input.title, now);
    if (input.synopsis !== undefined) book.setSynopsis(input.synopsis, now);
    if (input.methodId !== undefined) book.setMethodId(input.methodId, now);
    if (input.status !== undefined) book.setStatus(input.status, now);
    await this.books.save(book);
    return book;
  }
}

export class DeleteBook {
  constructor(private readonly books: BookRepository) {}

  async execute(userId: string, bookId: string): Promise<void> {
    const existing = await this.books.findById(userId, bookId);
    if (existing === null) throw new BookNotFoundError();
    await this.books.delete(userId, bookId);
  }
}
