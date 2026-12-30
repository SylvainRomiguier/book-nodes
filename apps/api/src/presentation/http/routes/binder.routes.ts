import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { Container } from "../../../container.js";
import { makeAuthenticateHook } from "../hooks.js";
import { BINDER_ITEM_KINDS, type BinderItemKind } from "../../../domain/binder/binder-item.js";
import { aiActionRequestSchema } from "@book-nodes/shared";

const createSchema = z.object({
  parentId: z.string().min(1).nullish(),
  kind: z.enum(BINDER_ITEM_KINDS as [BinderItemKind, ...BinderItemKind[]]),
  title: z.string().trim().min(1),
});
const updateSchema = z.object({
  title: z.string().trim().min(1).optional(),
  content: z.string().nullable().optional(),
});
const moveSchema = z.object({ parentId: z.string().min(1).nullish() });
const reorderSchema = z.object({ position: z.coerce.number().int().positive() });
// Shared with the web client so wire shape and validation live in one place.
const aiSchema = aiActionRequestSchema;

/** Wire shape for a binder item; the domain entity is never sent as-is. */
interface BinderItemWire {
  id: string;
  bookId: string;
  parentId: string | null;
  kind: string;
  title: string;
  content: string | null;
  order: number;
  sourceArtifactId: string | null;
  createdAt: string;
  updatedAt: string;
}

function itemJson(item: BinderItemLike): BinderItemWire {
  return {
    id: item.id,
    bookId: item.bookId,
    parentId: item.parentId,
    kind: item.kind,
    title: item.title,
    content: item.content,
    order: item.order,
    sourceArtifactId: item.sourceArtifactId,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

/** Structural view of a BinderItem the wire mapper needs. */
interface BinderItemLike {
  id: string;
  bookId: string;
  parentId: string | null;
  kind: string;
  title: string;
  content: string | null;
  order: number;
  sourceArtifactId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function binderRoutes(app: FastifyInstance, container: Container): void {
  const authenticate = makeAuthenticateHook(container);
  const auth = { preHandler: [authenticate] };

  app.get<{ Params: { bookId: string } }>("/api/books/:bookId/binder/tree", auth, async (req) => {
    await container.getBook.execute(req.session!.userId, req.params.bookId);
    const items = await container.listBinderTree.execute(req.session!.userId, req.params.bookId);
    return { items: items.map(itemJson) };
  });

  app.post<{ Params: { bookId: string } }>("/api/books/:bookId/binder/items", auth, async (req) => {
    await container.getBook.execute(req.session!.userId, req.params.bookId);
    const body = createSchema.parse(req.body);
    const item = await container.createBinderItem.execute({
      userId: req.session!.userId,
      bookId: req.params.bookId,
      parentId: body.parentId ?? null,
      kind: body.kind,
      title: body.title,
    });
    return { item: itemJson(item) };
  });

  app.patch<{ Params: { id: string } }>("/api/binder/items/:id", auth, async (req) => {
    const body = updateSchema.parse(req.body);
    const item = await container.updateBinderItem.execute({
      userId: req.session!.userId,
      itemId: req.params.id,
      ...body,
    });
    return { item: itemJson(item) };
  });

  app.post<{ Params: { id: string } }>("/api/binder/items/:id/move", auth, async (req) => {
    const body = moveSchema.parse(req.body);
    const item = await container.moveBinderItem.execute({
      userId: req.session!.userId,
      itemId: req.params.id,
      newParentId: body.parentId ?? null,
    });
    return { item: itemJson(item) };
  });

  app.post<{ Params: { id: string } }>("/api/binder/items/:id/reorder", auth, async (req) => {
    const body = reorderSchema.parse(req.body);
    const items = await container.reorderBinderItems.execute({
      userId: req.session!.userId,
      itemId: req.params.id,
      position: body.position,
    });
    return { items: items.map(itemJson) };
  });

  app.delete<{ Params: { id: string } }>("/api/binder/items/:id", auth, async (req) => {
    const cascade = req.query as { cascade?: string };
    await container.deleteBinderItem.execute({
      userId: req.session!.userId,
      itemId: req.params.id,
      cascade: cascade.cascade === "true",
    });
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/api/binder/items/:id/ai", auth, async (req) => {
    const body = aiSchema.parse(req.body);
    const candidate = await container.runTextAction.execute({
      userId: req.session!.userId,
      itemId: req.params.id,
      action: body.action,
      selection: body.selection,
      targetWords: body.targetWords,
    });
    // A candidate, never an applied change: the user must save explicitly.
    return { candidate };
  });
}
