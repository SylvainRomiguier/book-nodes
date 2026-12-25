import Fastify, { type FastifyInstance } from "fastify";

/**
 * Builds a Fastify instance without listening — used by both main.ts and the
 * HTTP integration tests (fastify.inject).
 */
export function buildServer(): FastifyInstance {
  const app = Fastify({ logger: false });

  app.get("/api/health", async () => ({ status: "ok" }));

  return app;
}
