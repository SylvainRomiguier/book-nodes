import { describe, expect, it } from "vitest";
import { scaffoldStateResponseSchema } from "@book-nodes/shared";
import { buildServer } from "../src/presentation/http/server.js";
import { buildContainer, type Container } from "../src/container.js";
import { MIGRATIONS_DIR } from "../src/config/paths.js";

const SECRET = "methods-test-secret-0123456789abcdef";

function makeServer() {
  const container = buildContainer({
    databasePath: ":memory:",
    jwtSecret: SECRET,
    migrationsDir: MIGRATIONS_DIR,
  });
  return { app: buildServer(container), container };
}

async function adminToken(container: Container): Promise<string> {
  await container.bootstrapAdmin.execute({ login: "root", password: "pw-pw-pw-pw" });
  return container.authenticateUser.execute({ login: "root", password: "pw-pw-pw-pw" });
}

async function memberToken(app: ReturnType<typeof makeServer>["app"], admin: string): Promise<string> {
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
  return (await accept.json()).token;
}

describe("methods + scaffold HTTP surface", () => {
  it("lists and fetches catalog methods", async () => {
    const { app, container } = makeServer();
    const token = await adminToken(container);
    const headers = { authorization: `Bearer ${token}` };

    const list = await app.inject({ method: "GET", url: "/api/methods", headers });
    expect(list.statusCode).toBe(200);
    const methods = (await list.json()).methods;
    expect(methods).toHaveLength(5);
    // The web wizard renders steps from this list; it must match
    // methodsResponseSchema (full definitions, not a summary).
    for (const m of methods) {
      expect(m).toHaveProperty("id");
      expect(m).toHaveProperty("slug");
      expect(Array.isArray(m.steps)).toBe(true);
      expect(m.steps.length).toBeGreaterThan(0);
    }

    const one = await app.inject({ method: "GET", url: "/api/methods/save-the-cat", headers });
    expect((await one.json()).method.steps).toHaveLength(15);

    const missing = await app.inject({ method: "GET", url: "/api/methods/nope", headers });
    expect(missing.statusCode).toBe(404);
    await app.close();
  });

  it("runs a full save-the-cat scaffold over HTTP and isolates users", async () => {
    const { app, container } = makeServer();
    const admin = await adminToken(container);
    const member = await memberToken(app, admin);
    const adminHeaders = { authorization: `Bearer ${admin}` };
    const memberHeaders = { authorization: `Bearer ${member}` };

    const book = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: adminHeaders,
      payload: { title: "Scaffolded" },
    });
    const bookId = (await book.json()).book.id;

    const started = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold`,
      headers: adminHeaders,
      payload: { methodSlug: "save-the-cat" },
    });
    expect(started.statusCode).toBe(200);
    const session = (await started.json()).session;
    expect(session.status).toBe("in-progress");

    // Walk all 15 beats in catalog order.
    const stepsRes = await app.inject({ method: "GET", url: "/api/methods/save-the-cat", headers: adminHeaders });
    const steps = (await stepsRes.json()).method.steps;
    for (const step of steps) {
      const res = await app.inject({
        method: "POST",
        url: `/api/books/${bookId}/scaffold/answer`,
        headers: adminHeaders,
        payload: { stepKey: step.key, value: step.input.type === "list" ? ["a", "b"] : "some prose" },
      });
      expect(res.statusCode).toBe(200);
    }

    const state = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/scaffold`,
      headers: adminHeaders,
    });
    const body = await state.json();
    expect(body.session.status).toBe("completed");
    expect(body.artifacts).toHaveLength(15);
    expect(body.artifacts.every((a: { kind: string }) => a.kind === "beat")).toBe(true);

    // Completion materializes the skeleton: one binder document per step,
    // in catalog order, carrying the answer as content.
    const tree = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/binder/tree`,
      headers: adminHeaders,
    });
    expect(tree.statusCode).toBe(200);
    const items = (await tree.json()).items as Array<{
      kind: string;
      title: string;
      content: string | null;
      order: number;
      parentId: string | null;
    }>;
    expect(items).toHaveLength(15);
    expect(items.every((item) => item.kind === "document")).toBe(true);
    expect(items.every((item) => item.parentId === null)).toBe(true);
    expect(items.map((item) => item.title)).toEqual(
      steps.map((step: { title: string }) => step.title),
    );
    expect(items.map((item) => item.order)).toEqual(steps.map((_step: unknown, i: number) => i + 1));
    expect(items.map((item) => item.content)).toEqual(
      steps.map((step: { input: { type: string } }) => (step.input.type === "list" ? "a\nb" : "some prose")),
    );

    // Cross-user: member cannot see the admin's scaffold.
    const cross = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/scaffold`,
      headers: memberHeaders,
    });
    expect(cross.statusCode).toBe(404);

    // Cross-user: member cannot even reach the admin's binder tree.
    const memberTree = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/binder/tree`,
      headers: memberHeaders,
    });
    expect(memberTree.statusCode).toBe(404);
    await app.close();
  });

  it("returns fake-provider suggestions for every step, including previously gated ones", async () => {
    const { app, container } = makeServer();
    const admin = await adminToken(container);
    const headers = { authorization: `Bearer ${admin}` };

    const book = await app.inject({
      method: "POST",
      url: "/api/books",
      headers,
      payload: { title: "AI" },
    });
    const bookId = (await book.json()).book.id;
    await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold`,
      headers,
      payload: { methodSlug: "save-the-cat" },
    });

    const suggested = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold/suggest`,
      headers,
      payload: { stepKey: "theme-stated" },
    });
    expect(suggested.statusCode).toBe(200);
    expect((await suggested.json()).suggestion).toContain("[fake-suggestion]");

    // `setup` had no prompt and no suggestWithAi flag before this feature.
    const previouslyGated = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold/suggest`,
      headers,
      payload: { stepKey: "setup" },
    });
    expect(previouslyGated.statusCode).toBe(200);
    expect((await previouslyGated.json()).suggestion).toContain("[fake-suggestion]");

    const unknown = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold/suggest`,
      headers,
      payload: { stepKey: "no-such-step" },
    });
    expect(unknown.statusCode).toBe(404);
    await app.close();
  });

  it("GET scaffold state satisfies the shared DTO contract when artifacts exist", async () => {
    const { app, container } = makeServer();
    const token = await adminToken(container);
    const headers = { authorization: `Bearer ${token}` };

    const book = await app.inject({
      method: "POST",
      url: "/api/books",
      headers,
      payload: { title: "Contract" },
    });
    const { id: bookId } = (await book.json()).book;

    const methods = await app.inject({ method: "GET", url: "/api/methods", headers });
    const stc = (await methods.json()).methods.find(
      (m: { slug: string }) => m.slug === "save-the-cat",
    );
    const producingStep = stc.steps.find(
      (s: { key: string; produces?: unknown }) => s.produces !== undefined,
    );
    expect(producingStep).toBeDefined();

    await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold`,
      headers,
      payload: { methodSlug: "save-the-cat" },
    });
    const answered = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold/answer`,
      headers,
      payload: { stepKey: producingStep.key, value: "some value" },
    });
    expect(answered.statusCode).toBe(200);

    const state = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/scaffold`,
      headers,
    });
    expect(state.statusCode).toBe(200);
    // The web client parses this body with scaffoldStateResponseSchema; the
    // route must translate domain artifacts into the DTO contract (`value`).
    expect(scaffoldStateResponseSchema.safeParse(await state.json()).success).toBe(true);
    await app.close();
  });
});
