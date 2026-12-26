import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { Container } from "../../../container.js";
import { makeAuthenticateHook } from "../hooks.js";
import { NotFoundError } from "../../../domain/errors.js";

const startSchema = z.object({ methodSlug: z.string().min(1) });
const answerSchema = z.object({ stepKey: z.string().min(1), value: z.unknown() });
const suggestSchema = z.object({ stepKey: z.string().min(1) });

export function methodsRoutes(app: FastifyInstance, container: Container): void {
  const authenticate = makeAuthenticateHook(container);
  const auth = { preHandler: [authenticate] };

  app.get("/api/methods", auth, async () => {
    // Full definitions: the web wizard renders steps from this list
    // (methodsResponseSchema requires `steps` on every method).
    return { methods: container.listMethods.execute() };
  });

  app.get<{ Params: { slug: string } }>("/api/methods/:slug", auth, async (req) => {
    const method = container.listMethods
      .execute()
      .find((m) => m.slug === req.params.slug || m.id === req.params.slug);
    if (!method) throw new NotFoundError("Method");
    return { method };
  });

  app.get<{ Params: { bookId: string } }>("/api/books/:bookId/scaffold", auth, async (req) => {
    const state = await container.getScaffoldState.execute(req.session!.userId, req.params.bookId);
    if (state.session === null) throw new NotFoundError("Scaffold");
    return {
      session: state.session,
      answers: state.answers,
      // Presentation translation: the domain Artifact carries `payload`, the
      // shared DTO contract (packages/shared) exposes it as `value`.
      artifacts: state.artifacts.map((a) => ({
        id: a.id,
        methodStepKey: a.methodStepKey,
        value: a.payload,
        kind: a.kind,
      })),
    };
  });

  app.post<{ Params: { bookId: string } }>("/api/books/:bookId/scaffold", auth, async (req) => {
    const body = startSchema.parse(req.body);
    const session = await container.startScaffold.execute({
      userId: req.session!.userId,
      bookId: req.params.bookId,
      methodSlug: body.methodSlug,
    });
    return { session };
  });

  app.post<{ Params: { bookId: string } }>("/api/books/:bookId/scaffold/answer", auth, async (req) => {
    const body = answerSchema.parse(req.body);
    const result = await container.answerStep.execute({
      userId: req.session!.userId,
      bookId: req.params.bookId,
      stepKey: body.stepKey,
      value: body.value,
    });
    return { session: result.session, artifacts: result.artifacts };
  });

  app.post<{ Params: { bookId: string } }>("/api/books/:bookId/scaffold/suggest", auth, async (req) => {
    const body = suggestSchema.parse(req.body);
    const suggestion = await container.suggestForStep.execute({
      userId: req.session!.userId,
      bookId: req.params.bookId,
      stepKey: body.stepKey,
    });
    return { suggestion };
  });
}