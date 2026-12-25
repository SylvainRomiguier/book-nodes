import type { Session } from "../../domain/identity/ports.js";
import { AccessDeniedError } from "../../domain/identity/errors.js";

/** Admin-only use cases gate on the actor's role from the verified session. */
export function requireAdmin(actor: Session): void {
  if (actor.role !== "admin") throw new AccessDeniedError();
}
