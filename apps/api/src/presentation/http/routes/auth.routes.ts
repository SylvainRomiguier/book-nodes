import { z } from "zod";
import type { FastifyInstance } from "fastify";
import type { Container } from "../../../container.js";

const loginSchema = z.object({
  login: z.string().min(1),
  password: z.string().min(1),
});

const acceptInviteSchema = z.object({
  rawToken: z.string().min(1),
  password: z.string().min(8),
});

export function authRoutes(app: FastifyInstance, container: Container): void {
  app.post("/api/auth/login", async (req) => {
    const body = loginSchema.parse(req.body);
    const token = await container.authenticateUser.execute(body);
    return { token };
  });

  app.post("/api/auth/accept-invite", async (req) => {
    const body = acceptInviteSchema.parse(req.body);
    const token = await container.acceptInvite.execute(body);
    return { token };
  });
}
