import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { openDatabase } from "../src/infrastructure/persistence/database.js";
import { runMigrations } from "../src/infrastructure/persistence/migrate.js";
import { SqliteInviteRepository } from "../src/infrastructure/persistence/sqlite-invite-repository.js";
import { SqliteUserRepository } from "../src/infrastructure/persistence/sqlite-user-repository.js";
import { Argon2PasswordHasher } from "../src/infrastructure/security/argon2-hasher.js";
import { JwtTokenService } from "../src/infrastructure/security/jwt-token-service.js";
import { BootstrapAdmin } from "../src/application/identity/bootstrap-admin.js";
import { CreateInvite } from "../src/application/identity/create-invite.js";
import { AcceptInvite } from "../src/application/identity/accept-invite.js";
import { AuthenticateUser } from "../src/application/identity/authenticate-user.js";
import { DeactivateUser } from "../src/application/identity/admin-users.js";
import {
  InvalidCredentialsError,
  InvalidTokenError,
  InviteExpiredError,
  InviteUsedError,
} from "../src/domain/identity/errors.js";
import type { Session } from "../src/domain/identity/ports.js";
import { FixedClock } from "./support/in-memory.js";
import { loadEnv } from "../src/config/env.js";

const MIGRATIONS_DIR = join(new URL(".", import.meta.url).pathname, "..", "migrations");
const SECRET = "integration-test-secret-0123456789";

function wire() {
  const db = openDatabase(":memory:");
  runMigrations(db, MIGRATIONS_DIR);
  return {
    users: new SqliteUserRepository(db),
    invites: new SqliteInviteRepository(db),
    hasher: new Argon2PasswordHasher(),
    tokens: new JwtTokenService(SECRET),
    clock: new FixedClock(new Date("2026-01-01T00:00:00.000Z")),
  };
}

const ADMIN: Session = { userId: "admin-1", role: "admin" };

describe("identity adapters (real argon2id + real JWT + SQLite)", () => {
  it("bootstraps an admin and authenticates with a verifiable JWT", async () => {
    const { users, hasher, tokens, clock } = wire();
    await new BootstrapAdmin(users, hasher, clock).execute({
      login: "root",
      password: "hunter2-hunter2",
    });

    const authenticate = new AuthenticateUser(users, hasher, tokens);
    const jwt = await authenticate.execute({ login: "root", password: "hunter2-hunter2" });
    const session = await tokens.verify(jwt);
    expect(session.role).toBe("admin");

    await expect(authenticate.execute({ login: "root", password: "wrong" }))
      .rejects.toThrow(InvalidCredentialsError);
    await expect(tokens.verify("not-a-jwt")).rejects.toThrow(InvalidTokenError);
  });

  it("runs the full invite lifecycle against SQLite", async () => {
    const { users, invites, hasher, tokens, clock } = wire();
    await new BootstrapAdmin(users, hasher, clock).execute({ login: "root", password: "pw-pw-pw-pw" });

    const invite = await new CreateInvite(users, invites, clock)
      .execute(ADMIN, { login: "  Member@Example.com " });
    const authenticate = new AuthenticateUser(users, hasher, tokens);

    // Pending user cannot authenticate before accepting.
    await expect(authenticate.execute({ login: "member@example.com", password: "x" }))
      .rejects.toThrow(InvalidCredentialsError);

    const jwt = await new AcceptInvite(invites, users, hasher, tokens, clock)
      .execute({ rawToken: invite.rawToken, password: "member-pw-1" });
    expect((await tokens.verify(jwt)).role).toBe("user");

    await expect(authenticate.execute({ login: "member@example.com", password: "member-pw-1" }))
      .resolves.toBeTypeOf("string");

    // One-time use is enforced across separate use-case invocations (fresh entities).
    await expect(
      new AcceptInvite(invites, users, hasher, tokens, clock).execute({
        rawToken: invite.rawToken,
        password: "member-pw-1",
      }),
    ).rejects.toThrow(InviteUsedError);
  });

  it("enforces invite expiry", async () => {
    const { users, invites, hasher, clock } = wire();
    await new BootstrapAdmin(users, hasher, clock).execute({ login: "root", password: "pw-pw-pw-pw" });
    const invite = await new CreateInvite(users, invites, clock)
      .execute(ADMIN, { login: "late" });

    clock.set(new Date(Date.parse(invite.expiresAt) + 60_000));
    await expect(
      new AcceptInvite(invites, users, hasher, new JwtTokenService(SECRET), clock).execute({
        rawToken: invite.rawToken,
        password: "pw",
      }),
    ).rejects.toThrow(InviteExpiredError);
  });

  it("blocks deactivated users from authenticating", async () => {
    const { users, invites, hasher, tokens, clock } = wire();
    await new BootstrapAdmin(users, hasher, clock).execute({ login: "root", password: "pw-pw-pw-pw" });
    const invite = await new CreateInvite(users, invites, clock)
      .execute(ADMIN, { login: "member" });
    await new AcceptInvite(invites, users, hasher, tokens, clock)
      .execute({ rawToken: invite.rawToken, password: "pw" });

    const member = await users.findByLogin("member");
    expect(member).not.toBeNull();
    await new DeactivateUser(users).execute(ADMIN, { userId: member!.id });

    await expect(
      new AuthenticateUser(users, hasher, tokens).execute({ login: "member", password: "pw" }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it("fails fast when a production secret is missing", () => {
    expect(() => loadEnv({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({} as NodeJS.ProcessEnv)).not.toThrow();
  });
});
