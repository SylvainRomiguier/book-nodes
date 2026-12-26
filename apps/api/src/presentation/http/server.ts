import Fastify, { type FastifyInstance } from "fastify";
import type { Container } from "../../container.js";
import type { Session } from "../../domain/identity/ports.js";
import { registerErrorHandler } from "./error-handler.js";
import { authRoutes } from "./routes/auth.routes.js";
import { adminRoutes } from "./routes/admin.routes.js";
import { booksRoutes } from "./routes/books.routes.js";
import { methodsRoutes } from "./routes/methods.routes.js";
import { binderRoutes } from "./routes/binder.routes.js";

declare module "fastify" {
  interface FastifyRequest {
    session: Session | null;
  }
}

/**
 * Builds a Fastify instance without listening — used by main.ts and the HTTP
 * integration tests (fastify.inject). All wiring enters through the container.
 */
export function buildServer(container: Container): FastifyInstance {
  const app = Fastify({ logger: false });

  app.decorateRequest("session", null);
  registerErrorHandler(app);

  app.get("/api/health", async () => ({ status: "ok" }));

  authRoutes(app, container);
  adminRoutes(app, container);
  booksRoutes(app, container);
  methodsRoutes(app, container);
  binderRoutes(app, container);

  return app;
}
