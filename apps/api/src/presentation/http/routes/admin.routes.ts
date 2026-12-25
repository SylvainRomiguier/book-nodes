import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { Container } from "../../../container.js";
import { makeAuthenticateHook, requireAdminHook } from "../hooks.js";

const createInviteSchema = z.object({ login: z.string().min(1) });
const deactivateSchema = z.object({ status: z.literal("disabled") });

export function adminRoutes(app: FastifyInstance, container: Container): void {
  const authenticate = makeAuthenticateHook(container);
  const guard = { preHandler: [authenticate, requireAdminHook] };

  app.post("/api/admin/invites", guard, async (req) => {
    const body = createInviteSchema.parse(req.body);
    const invite = await container.createInvite.execute(req.session!, body);
    // The raw token is returned once, to the admin, who emails it manually.
    return { rawToken: invite.rawToken, expiresAt: invite.expiresAt, login: invite.login };
  });

  app.get("/api/admin/users", guard, async (req) => {
    const users = await container.listUsers.execute(req.session!);
    return {
      users: users.map((u) => ({
        id: u.id,
        login: u.login,
        role: u.role,
        status: u.status,
        createdAt: u.createdAt,
      })),
    };
  });

  app.patch<{ Params: { id: string } }>("/api/admin/users/:id", guard, async (req) => {
    deactivateSchema.parse(req.body);
    await container.deactivateUser.execute(req.session!, { userId: req.params.id });
    return { ok: true };
  });
}
