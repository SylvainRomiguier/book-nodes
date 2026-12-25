import { describe, expect, it } from "vitest";
import { buildServer } from "../src/presentation/http/server.js";
import { buildContainer } from "../src/container.js";
import { MIGRATIONS_DIR } from "../src/config/paths.js";
import { FixedClock } from "./support/in-memory.js";

const SECRET = "http-test-secret-0123456789abcdef";

function makeServer(clock?: FixedClock) {
  const container = buildContainer({
    databasePath: ":memory:",
    jwtSecret: SECRET,
    migrationsDir: MIGRATIONS_DIR,
    clock,
  });
  return { app: buildServer(container), container };
}

async function json(res: Awaited<ReturnType<ReturnType<typeof makeServer>["app"]["inject"]>>) {
  return res.json();
}

describe("identity HTTP surface", () => {
  it("serves health without auth", async () => {
    const { app } = makeServer();
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it("has no public registration route", async () => {
    const { app } = makeServer();
    const res = await app.inject({ method: "POST", url: "/api/auth/register", payload: {} });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it("rejects bad credentials and validates bodies", async () => {
    const { app, container } = makeServer();
    await container.bootstrapAdmin.execute({ login: "root", password: "pw-pw-pw-pw" });

    const bad = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { login: "root", password: "wrong" },
    });
    expect(bad.statusCode).toBe(401);
    expect((await json(bad)).error.code).toBe("invalid_credentials");

    const invalid = await app.inject({ method: "POST", url: "/api/auth/login", payload: {} });
    expect(invalid.statusCode).toBe(400);
    expect((await json(invalid)).error.code).toBe("validation_error");
    await app.close();
  });

  it("gates admin routes on the bearer token and role", async () => {
    const { app, container } = makeServer();
    await container.bootstrapAdmin.execute({ login: "root", password: "pw-pw-pw-pw" });
    const adminToken = await container.authenticateUser.execute({
      login: "root",
      password: "pw-pw-pw-pw",
    });

    const noToken = await app.inject({ method: "GET", url: "/api/admin/users" });
    expect(noToken.statusCode).toBe(401);

    const badToken = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: { authorization: "Bearer ***" },
    });
    expect(badToken.statusCode).toBe(401);

    const asAdmin = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(asAdmin.statusCode).toBe(200);
    expect((await json(asAdmin)).users.length).toBe(1);
    await app.close();
  });

  it("runs the invite lifecycle over HTTP and blocks deactivated users", async () => {
    const { app, container } = makeServer();
    await container.bootstrapAdmin.execute({ login: "root", password: "pw-pw-pw-pw" });
    const adminToken = await container.authenticateUser.execute({
      login: "root",
      password: "pw-pw-pw-pw",
    });
    const adminHeader = { authorization: `Bearer ${adminToken}` };

    const inviteRes = await app.inject({
      method: "POST",
      url: "/api/admin/invites",
      headers: adminHeader,
      payload: { login: " Member " },
    });
    expect(inviteRes.statusCode).toBe(200);
    const { rawToken } = await json(inviteRes);

    const acceptRes = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { rawToken, password: "member-pw-1" },
    });
    expect(acceptRes.statusCode).toBe(200);
    const memberToken = (await json(acceptRes)).token;

    const memberLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { login: "member", password: "member-pw-1" },
    });
    expect(memberLogin.statusCode).toBe(200);

    const memberSeesAdmin = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${memberToken}` },
    });
    expect(memberSeesAdmin.statusCode).toBe(403);

    const usersRes = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: adminHeader,
    });
    const memberId = (await json(usersRes)).users.find(
      (u: { login: string }) => u.login === "member",
    ).id;

    const deactivateRes = await app.inject({
      method: "PATCH",
      url: `/api/admin/users/${memberId}`,
      headers: adminHeader,
      payload: { status: "disabled" },
    });
    expect(deactivateRes.statusCode).toBe(200);

    const blockedLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { login: "member", password: "member-pw-1" },
    });
    expect(blockedLogin.statusCode).toBe(401);
    await app.close();
  });

  it("maps expired invites to 410", async () => {
    const clock = new FixedClock(new Date("2026-01-01T00:00:00.000Z"));
    const { app, container } = makeServer(clock);
    await container.bootstrapAdmin.execute({ login: "root", password: "pw-pw-pw-pw" });
    const adminToken = await container.authenticateUser.execute({
      login: "root",
      password: "pw-pw-pw-pw",
    });

    const inviteRes = await app.inject({
      method: "POST",
      url: "/api/admin/invites",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { login: "late" },
    });
    const { rawToken, expiresAt } = await json(inviteRes);
    clock.set(new Date(Date.parse(expiresAt) + 1000));

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { rawToken, password: "late-pw-1" },
    });
    expect(res.statusCode).toBe(410);
    await app.close();
  });
});
