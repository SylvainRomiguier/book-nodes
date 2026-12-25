import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { Container } from "../../../container.js";
import { makeAuthenticateHook } from "../hooks.js";

const createBookSchema = z.object({
  title: z.string().trim().min(1),
  synopsis: z.string().nullish(),
  methodId: z.string().nullish(),
});

const updateBookSchema = z.object({
  title: z.string().trim().min(1).optional(),
  synopsis: z.string().nullish(),
  methodId: z.string().nullish(),
  status: z.enum(["draft", "in-progress", "completed"]).optional(),
});

export function booksRoutes(app: FastifyInstance, container: Container): void {
  const authenticate = makeAuthenticateHook(container);
  const auth = { preHandler: [authenticate] };

  app.get("/api/books", auth, async (req) => {
    const books = await container.listBooks.execute(req.session!.userId);
    return { books: books.map((b) => b.toJSON()) };
  });

  app.post("/api/books", auth, async (req) => {
    const body = createBookSchema.parse(req.body);
    const book = await container.createBook.execute({
      userId: req.session!.userId,
      ...body,
    });
    return { book: book.toJSON() };
  });

  app.get<{ Params: { id: string } }>("/api/books/:id", auth, async (req) => {
    const book = await container.getBook.execute(req.session!.userId, req.params.id);
    return { book: book.toJSON() };
  });

  app.patch<{ Params: { id: string } }>("/api/books/:id", auth, async (req) => {
    const body = updateBookSchema.parse(req.body);
    const book = await container.updateBook.execute({
      userId: req.session!.userId,
      bookId: req.params.id,
      ...body,
    });
    return { book: book.toJSON() };
  });

  app.delete<{ Params: { id: string } }>("/api/books/:id", auth, async (req) => {
    await container.deleteBook.execute(req.session!.userId, req.params.id);
    return { ok: true };
  });
}
