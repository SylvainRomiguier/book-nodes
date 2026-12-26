import { randomBytes } from "node:crypto";
import type { Clock, InviteRepository, Session, UserRepository } from "../../domain/identity/ports.js";
import { DuplicateLoginError } from "../../domain/identity/errors.js";
import { requireAdmin } from "./guards.js";
import { InviteToken } from "../../domain/identity/invite-token.js";
import { hashToken } from "../../domain/identity/token.js";
import { User, normalizeLogin } from "../../domain/identity/user.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface InviteResult {
  rawToken: string;
  expiresAt: string;
  userId: string;
  login: string;
}

/** Admin creates a one-time invite for a not-yet-existing login. */
export class CreateInvite {
  constructor(
    private readonly users: UserRepository,
    private readonly invites: InviteRepository,
    private readonly clock: Clock,
  ) {}

  async execute(actor: Session, input: { login: string }): Promise<InviteResult> {
    requireAdmin(actor);
    const login = normalizeLogin(input.login);

    const existing = await this.users.findByLogin(login);
    if (existing !== null) throw new DuplicateLoginError(login);

    const now = this.clock.now();
    const rawToken = randomBytes(32).toString("base64url");
    const token = new InviteToken({
      id: crypto.randomUUID(),
      userId: crypto.randomUUID(),
      tokenHash: await hashToken(rawToken),
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS).toISOString(),
    });

    // The pending user row is created together with the invite; accepting the
    // invite activates it.
    const user = new User({
      id: token.userId,
      login,
      passwordHash: null,
      role: "user",
      status: "pending",
      createdAt: now.toISOString(),
    });
    await this.users.save(user);
    await this.invites.save(token);

    return { rawToken, expiresAt: token.expiresAt, userId: user.id, login };
  }
}

