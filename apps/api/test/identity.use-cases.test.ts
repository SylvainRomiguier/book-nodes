import { describe, expect, it } from "vitest";
import { AcceptInvite } from "../src/application/identity/accept-invite.js";
import { AuthenticateUser } from "../src/application/identity/authenticate-user.js";
import { BootstrapAdmin } from "../src/application/identity/bootstrap-admin.js";
import { CreateInvite } from "../src/application/identity/create-invite.js";
import { DeactivateUser, ListUsers } from "../src/application/identity/admin-users.js";
import { hashToken } from "../src/domain/identity/token.js";
import type { Session } from "../src/domain/identity/ports.js";
import {
  AccessDeniedError,
  AlreadyBootstrappedError,
  DuplicateLoginError,
  InvalidCredentialsError,
  InviteExpiredError,
  InviteUsedError,
} from "../src/domain/identity/errors.js";
import {
  FakePasswordHasher,
  FakeTokenService,
  FixedClock,
  InMemoryInviteRepository,
  InMemoryUserRepository,
} from "./support/in-memory.js";

const ADMIN: Session = { userId: "admin-1", role: "admin" };
const PLAIN_USER: Session = { userId: "user-1", role: "user" };
const T0 = new Date("2026-01-01T00:00:00.000Z");

function wire() {
  const users = new InMemoryUserRepository();
  const invites = new InMemoryInviteRepository();
  const hasher = new FakePasswordHasher();
  const tokens = new FakeTokenService();
  const clock = new FixedClock(T0);
  return { users, invites, hasher, tokens, clock };
}

describe("BootstrapAdmin", () => {
  it("creates the first admin and refuses afterwards", async () => {
    const { users, hasher, clock } = wire();
    const bootstrap = new BootstrapAdmin(users, hasher, clock);

    const admin = await bootstrap.execute({ login: "Root@Example.com", password: "pw" });
    expect(admin.role).toBe("admin");
    expect(admin.status).toBe("active");
    expect(admin.login).toBe("root@example.com");

    await expect(bootstrap.execute({ login: "another", password: "pw" }))
      .rejects.toThrow(AlreadyBootstrappedError);
  });
});

describe("CreateInvite", () => {
  it("rejects non-admin actors", async () => {
    const { users, invites, clock } = wire();
    const createInvite = new CreateInvite(users, invites, clock);
    await expect(createInvite.execute(PLAIN_USER, { login: "someone" }))
      .rejects.toThrow(AccessDeniedError);
  });

  it("rejects a login that already exists", async () => {
    const { users, invites, clock } = wire();
    await new BootstrapAdmin(users, new FakePasswordHasher(), clock)
      .execute({ login: "taken", password: "pw" });

    const createInvite = new CreateInvite(users, invites, clock);
    await expect(createInvite.execute(ADMIN, { login: "  TAKEN " }))
      .rejects.toThrow(DuplicateLoginError);
  });

  it("stores only the hash of the raw token", async () => {
    const { users, invites, clock } = wire();
    const createInvite = new CreateInvite(users, invites, clock);

    const result = await createInvite.execute(ADMIN, { login: "invitee" });
    const stored = await invites.findByTokenHash(await hashToken(result.rawToken));
    expect(stored).not.toBeNull();
    const raws = [...invites.invites.values()].map((t) => t.tokenHash);
    expect(raws).not.toContain(result.rawToken);
  });
});

describe("AcceptInvite", () => {
  it("activates the pending user and issues a token", async () => {
    const { users, invites, hasher, tokens, clock } = wire();
    const invite = await new CreateInvite(users, invites, clock)
      .execute(ADMIN, { login: "newbie" });

    const token = await new AcceptInvite(invites, users, hasher, tokens, clock)
      .execute({ rawToken: invite.rawToken, password: "secret" });

    expect(token).toMatch(/^fake-token:/);
    const user = await users.findByLogin("newbie");
    expect(user?.status).toBe("active");
    expect(user?.canAuthenticate()).toBe(true);
  });

  it("enforces one-time use", async () => {
    const { users, invites, hasher, tokens, clock } = wire();
    const invite = await new CreateInvite(users, invites, clock)
      .execute(ADMIN, { login: "newbie" });
    const accept = new AcceptInvite(invites, users, hasher, tokens, clock);

    await accept.execute({ rawToken: invite.rawToken, password: "secret" });
    await expect(accept.execute({ rawToken: invite.rawToken, password: "secret" }))
      .rejects.toThrow(InviteUsedError);
  });

  it("enforces expiry", async () => {
    const { users, invites, hasher, tokens, clock } = wire();
    const invite = await new CreateInvite(users, invites, clock)
      .execute(ADMIN, { login: "newbie" });

    clock.set(new Date(Date.parse(invite.expiresAt) + 1000));
    const accept = new AcceptInvite(invites, users, hasher, tokens, clock);
    await expect(accept.execute({ rawToken: invite.rawToken, password: "secret" }))
      .rejects.toThrow(InviteExpiredError);
  });
});

describe("AuthenticateUser", () => {
  it("accepts valid credentials and rejects everything else", async () => {
    const { users, invites, hasher, tokens, clock } = wire();
    await new BootstrapAdmin(users, hasher, clock).execute({ login: "root", password: "pw" });

    const rawInvite = await new CreateInvite(users, invites, clock)
      .execute(ADMIN, { login: "member" });
    const authenticate = new AuthenticateUser(users, hasher, tokens);

    // Pending user cannot authenticate:
    await expect(authenticate.execute({ login: "member", password: "x" }))
      .rejects.toThrow(InvalidCredentialsError);

    // Activate through the invite flow with the real raw token:
    await new AcceptInvite(invites, users, hasher, tokens, clock)
      .execute({ rawToken: rawInvite.rawToken, password: "pw" });

    await expect(authenticate.execute({ login: "member", password: "pw" }))
      .resolves.toMatch(/^fake-token:/);
    await expect(authenticate.execute({ login: "member", password: "wrong" }))
      .rejects.toThrow(InvalidCredentialsError);
    await expect(authenticate.execute({ login: "ghost", password: "pw" }))
      .rejects.toThrow(InvalidCredentialsError);
  });
});

describe("admin user management", () => {
  it("gates list/deactivate on the admin role and blocks deactivated logins", async () => {
    const { users, invites, hasher, tokens, clock } = wire();
    await new BootstrapAdmin(users, hasher, clock).execute({ login: "root", password: "pw" });
    const rawInvite = await new CreateInvite(users, invites, clock)
      .execute(ADMIN, { login: "member" });
    await new AcceptInvite(invites, users, hasher, tokens, clock)
      .execute({ rawToken: rawInvite.rawToken, password: "pw" });

    const listUsers = new ListUsers(users);
    const deactivate = new DeactivateUser(users);

    await expect(listUsers.execute(PLAIN_USER)).rejects.toThrow(AccessDeniedError);
    expect((await listUsers.execute(ADMIN)).length).toBe(2);

    const member = await users.findByLogin("member");
    expect(member).not.toBeNull();
    await deactivate.execute(ADMIN, { userId: member!.id });

    await expect(
      new AuthenticateUser(users, hasher, tokens).execute({ login: "member", password: "pw" }),
    ).rejects.toThrow(InvalidCredentialsError);
  });
});
