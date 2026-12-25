import type { FastifyRequest } from "fastify";
import { AccessDeniedError, InvalidTokenError } from "../../domain/identity/errors.js";
import type { Container } from "../../container.js";

/** Verifies the Bearer token and attaches the session to the request. */
export function makeAuthenticateHook(container: Container) {
  return async function authenticateHook(req: FastifyRequest): Promise<void> {
    const header = req.headers.authorization;
    if (header === undefined || !header.startsWith("Bearer ")) {
      throw new InvalidTokenError();
    }
    req.session = await container.tokens.verify(header.slice("Bearer ".length));
  };
}

/** Role gate for admin routes; must run after the authenticate hook. */
export async function requireAdminHook(req: FastifyRequest): Promise<void> {
  if (req.session?.role !== "admin") throw new AccessDeniedError();
}
