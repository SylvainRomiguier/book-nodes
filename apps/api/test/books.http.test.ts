import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, afterEach } from "vitest";
import { buildServer } from "../src/presentation/http/server.js";
import { buildContainer, type Container } from "../src/container.js";
import { MIGRATIONS_DIR } from "../src/config/paths.js";

const SECRET = "books-test-secret-0123456789abcdef";
const dirs: string[] = [];

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

function makeServer(databasePath = ":memory:") {
  const container = buildContainer({
    databasePath,
    jwtSecret: SECRET,
    migrationsDir: MIGRATIONS_DIR,
  });
  return { app: buildServer(container), container };
}

async function adminToken(container: Container): Promise<string> {
  await container.bootstrapAdmin.execute({ login: "root", password: "pw-pw-pw-pw" });
  return container.authenticateUser.execute({ login: "root", password: "pw-pw-pw-pw" });
}

describe("books HTTP surface", () => {
  it("requires a token", async () => {
    const { app } = makeServer();
    const res = await app.inject({ method: "GET", url: "/api/books" });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("validates create bodies", async () => {
    const { app, container } = makeServer();
    const token = await adminToken(container);
    const res = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    expect(res.statusCode).toBe(400);
    expect((await res.json()).error.code).toBe("validation_error");
    await app.close();
  });

  it("performs CRUD behind auth", async () => {
    const { app, container } = makeServer();
    const token = await adminToken(container);
    const headers = { authorization: `Bearer ${token}` };

    const created = await app.inject({
      method: "POST",
      url: "/api/books",
      headers,
      payload: { title: "  First Book  ", synopsis: "a synopsis" },
    });
    expect(created.statusCode).toBe(200);
    const book = (await created.json()).book;
    expect(book.title).toBe("First Book");
    expect(book.status).toBe("draft");

    const listed = await app.inject({ method: "GET", url: "/api/books", headers });
    expect((await listed.json()).books).toHaveLength(1);

    const got = await app.inject({ method: "GET", url: `/api/books/${book.id}`, headers });
    expect((await got.json()).book.id).toBe(book.id);

    const patched = await app.inject({
      method: "PATCH",
      url: `/api/books/${book.id}`,
      headers,
      payload: { title: "Renamed", status: "in-progress" },
    });
    expect((await patched.json()).book.status).toBe("in-progress");

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/books/${book.id}`,
      headers,
    });
    expect(deleted.statusCode).toBe(200);

    const gone = await app.inject({ method: "GET", url: `/api/books/${book.id}`, headers });
    expect(gone.statusCode).toBe(404);
    await app.close();
  });

  it("returns 404 for cross-user access", async () => {
    const { app, container } = makeServer();
    const admin = await adminToken(container);

    // Second user via the invite flow.
    const invite = await app.inject({
      method: "POST",
      url: "/api/admin/invites",
      headers: { authorization: `Bearer ${admin}` },
      payload: { login: "member" },
    });
    const { rawToken } = await invite.json();
    const accept = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { rawToken, password: "member-pw-1" },
    });
    const member = (await accept.json()).token;

    const created = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { authorization: `Bearer ${admin}` },
      payload: { title: "Admin's book" },
    });
    const adminBookId = (await created.json()).book.id;

    const memberSeesOwnEmpty = await app.inject({
      method: "GET",
      url: "/api/books",
      headers: { authorization: `Bearer ${member}` },
    });
    expect((await memberSeesOwnEmpty.json()).books).toHaveLength(0);

    const crossGet = await app.inject({
      method: "GET",
      url: `/api/books/${adminBookId}`,
      headers: { authorization: `Bearer ${member}` },
    });
    expect(crossGet.statusCode).toBe(404);

    const crossPatch = await app.inject({
      method: "PATCH",
      url: `/api/books/${adminBookId}`,
      headers: { authorization: `Bearer ${member}` },
      payload: { title: "hacked" },
    });
    expect(crossPatch.statusCode).toBe(404);

    const crossDelete = await app.inject({
      method: "DELETE",
      url: `/api/books/${adminBookId}`,
      headers: { authorization: `Bearer ${member}` },
    });
    expect(crossDelete.statusCode).toBe(404);
    await app.close();
  });

  it("persists books across restarts", async () => {
    const dir = mkdtempSync(join(tmpdir(), "book-nodes-"));
    dirs.push(dir);
    const dbPath = join(dir, "persist.db");

    const first = makeServer(dbPath);
    const token = await adminToken(first.container);
    await first.app.inject({
      method: "POST",
      url: "/api/books",
      headers: { authorization: `Bearer ${token}` },
      payload: { title: "Survivor" },
    });
    await first.app.close();

    const second = makeServer(dbPath);
    const listed = await second.app.inject({
      method: "GET",
      url: "/api/books",
      headers: { authorization: `Bearer ${token}` },
    });
    expect((await listed.json()).books).toHaveLength(1);
    await second.app.close();
  });
});
