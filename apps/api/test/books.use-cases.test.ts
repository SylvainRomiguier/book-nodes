import { describe, expect, it } from "vitest";
import { CreateBook, DeleteBook, GetBook, ListBooks, UpdateBook } from "../src/application/books/use-cases.js";
import { InMemoryBookRepository } from "./support/in-memory-books.js";
import { BookNotFoundError, InvalidStatusTransitionError } from "../src/domain/books/errors.js";
import { DomainInvariantError } from "../src/domain/errors.js";
import { FixedClock } from "./support/in-memory.js";

function makeUseCases(clock = new FixedClock(new Date("2026-01-01T00:00:00.000Z"))) {
  const books = new InMemoryBookRepository();
  return {
    books,
    clock,
    createBook: new CreateBook(books, clock),
    listBooks: new ListBooks(books),
    getBook: new GetBook(books),
    updateBook: new UpdateBook(books, clock),
    deleteBook: new DeleteBook(books),
  };
}

describe("books domain invariants", () => {
  it("rejects empty and blank titles", async () => {
    const uc = makeUseCases();
    await expect(uc.createBook.execute({ userId: "u1", title: "" }))
      .rejects.toThrow(DomainInvariantError);
    await expect(uc.createBook.execute({ userId: "u1", title: "   " }))
      .rejects.toThrow(DomainInvariantError);
  });

  it("trims the title on create and update", async () => {
    const uc = makeUseCases();
    const book = await uc.createBook.execute({ userId: "u1", title: "  My Book  " });
    expect(book.title).toBe("My Book");
    const updated = await uc.updateBook.execute({ userId: "u1", bookId: book.id, title: " Renamed " });
    expect(updated.title).toBe("Renamed");
  });

  it("walks the allowed status chain", async () => {
    const uc = makeUseCases();
    const book = await uc.createBook.execute({ userId: "u1", title: "T" });
    expect(book.status).toBe("draft");
    const started = await uc.updateBook.execute({ userId: "u1", bookId: book.id, status: "in-progress" });
    expect(started.status).toBe("in-progress");
    const back = await uc.updateBook.execute({ userId: "u1", bookId: book.id, status: "draft" });
    expect(back.status).toBe("draft");
    await uc.updateBook.execute({ userId: "u1", bookId: book.id, status: "in-progress" });
    const done = await uc.updateBook.execute({ userId: "u1", bookId: book.id, status: "completed" });
    expect(done.status).toBe("completed");
  });

  it("forbids transitions out of a completed book", async () => {
    const uc = makeUseCases();
    const book = await uc.createBook.execute({ userId: "u1", title: "T" });
    await uc.updateBook.execute({ userId: "u1", bookId: book.id, status: "in-progress" });
    await uc.updateBook.execute({ userId: "u1", bookId: book.id, status: "completed" });
    await expect(uc.updateBook.execute({ userId: "u1", bookId: book.id, status: "in-progress" }))
      .rejects.toThrow(InvalidStatusTransitionError);
  });

  it("skips no status updates without error", async () => {
    const uc = makeUseCases();
    const book = await uc.createBook.execute({ userId: "u1", title: "T" });
    const same = await uc.updateBook.execute({ userId: "u1", bookId: book.id, status: "draft" });
    expect(same.status).toBe("draft");
  });
});

describe("books use cases", () => {
  it("isolates books per user", async () => {
    const uc = makeUseCases();
    const alice = await uc.createBook.execute({ userId: "alice", title: "Alice's book" });
    await uc.createBook.execute({ userId: "bob", title: "Bob's book" });

    expect((await uc.listBooks.execute("alice")).map((b) => b.title)).toEqual(["Alice's book"]);
    expect((await uc.listBooks.execute("bob")).map((b) => b.title)).toEqual(["Bob's book"]);
    await expect(uc.getBook.execute("bob", alice.id)).rejects.toThrow(BookNotFoundError);
    await expect(uc.updateBook.execute({ userId: "bob", bookId: alice.id, title: "x" }))
      .rejects.toThrow(BookNotFoundError);
    await expect(uc.deleteBook.execute("bob", alice.id)).rejects.toThrow(BookNotFoundError);
  });

  it("deletes only the addressed book", async () => {
    const uc = makeUseCases();
    const a = await uc.createBook.execute({ userId: "u1", title: "A" });
    const b = await uc.createBook.execute({ userId: "u1", title: "B" });
    await uc.deleteBook.execute("u1", a.id);
    expect((await uc.listBooks.execute("u1")).map((x) => x.id)).toEqual([b.id]);
    await expect(uc.getBook.execute("u1", a.id)).rejects.toThrow(BookNotFoundError);
  });
});
