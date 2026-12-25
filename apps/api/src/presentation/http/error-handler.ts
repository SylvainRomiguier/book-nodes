import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import {
  AccessDeniedError,
  AlreadyBootstrappedError,
  DomainError,
  DomainInvariantError,
  DuplicateLoginError,
  InvalidCredentialsError,
  InvalidInviteError,
  InvalidTokenError,
  InviteExpiredError,
  InviteUsedError,
  NotFoundError,
} from "../../domain/identity/errors.js";
import { LlmProviderError } from "../../domain/ai/llm-provider.js";

interface Classified {
  status: number;
  code: string;
  message: string;
}

/**
 * The single place where domain errors become HTTP responses. The domain never
 * knows about status codes; the presentation layer owns the translation.
 */
function classify(error: unknown): Classified {
  if (error instanceof ZodError) {
    return {
      status: 400,
      code: "validation_error",
      message: error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    };
  }
  if (error instanceof InvalidCredentialsError || error instanceof InvalidTokenError) {
    return { status: 401, code: "invalid_credentials", message: error.message };
  }
  if (error instanceof AccessDeniedError) {
    return { status: 403, code: "access_denied", message: error.message };
  }
  if (error instanceof NotFoundError) {
    return { status: 404, code: "not_found", message: error.message };
  }
  if (error instanceof DuplicateLoginError || error instanceof AlreadyBootstrappedError) {
    return { status: 409, code: "conflict", message: error.message };
  }
  if (error instanceof InviteExpiredError || error instanceof InviteUsedError) {
    return { status: 410, code: "invite_unusable", message: error.message };
  }
  if (error instanceof InvalidInviteError || error instanceof DomainInvariantError) {
    return { status: 400, code: "bad_request", message: error.message };
  }
  if (error instanceof LlmProviderError) {
    return { status: 502, code: "provider_error", message: error.message };
  }
  if (error instanceof DomainError) {
    return { status: 400, code: "domain_error", message: error.message };
  }
  const fastifyError = error as FastifyError;
  if (typeof fastifyError?.statusCode === "number") {
    return { status: fastifyError.statusCode, code: "http_error", message: fastifyError.message };
  }
  return { status: 500, code: "internal_error", message: "Internal error" };
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: unknown, _req: FastifyRequest, reply: FastifyReply) => {
    const { status, code, message } = classify(error);
    reply.status(status).send({ error: { code, message } });
  });
}
