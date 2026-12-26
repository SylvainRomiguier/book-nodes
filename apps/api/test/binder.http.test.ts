import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, afterEach } from "vitest";
import { buildServer } from "../src/presentation/http/server.js";
import { buildContainer, type Container } from "../src/container.js";
import { MIGRATIONS_DIR } from "../src/config/paths.js";
import { LlmProviderError, type LlmProvider, type LlmResponse } from "../src/domain/ai/llm-provider.js";

const SECRET = "binder-test-secret-0123456789abcdef";
const dirs: string[] = [];

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

function makeServer(databasePath = ":memory:", llm?: LlmProvider) {
  const container = buildContainer({
    databasePath,
    jwtSecret: SECRET,
    migrationsDir: MIGRATIONS_DIR,
    llm,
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

describe("binder HTTP surface", () => {
  it("builds, moves, reorders and cascades the tree", async () => {
    const { app, container } = makeServer();
    const token = await adminToken(container);
    const headers = { authorization: `Bearer ${token}` };

    const book = await app.inject({
      method: "POST",
      url: "/api/books",
      headers,
      payload: { title: "Binder book" },
    });
    const bookId = (await book.json()).book.id;

    const root = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/binder/items`,
      headers,
      payload: { kind: "folder", title: "Act I" },
    });
    const rootId = (await root.json()).item.id;

    const child = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/binder/items`,
      headers,
      payload: { kind: "folder", title: "Scene 1", parentId: rootId },
    });
    const childId = (await child.json()).item.id;

    const grand = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/binder/items`,
      headers,
      payload: { kind: "document", title: "Draft", parentId: childId },
    });
    const grandId = (await grand.json()).item.id;

    const note = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/binder/items`,
      headers,
      payload: { kind: "note", title: "Note" },
    });
    const noteId = (await note.json()).item.id;

    // Move the note under the child folder.
    const moved = await app.inject({
      method: "POST",
      url: `/api/binder/items/${noteId}/move`,
      headers,
      payload: { parentId: childId },
    });
    expect(moved.statusCode).toBe(200);
    expect((await moved.json()).item.parentId).toBe(childId);

    // Move-into-descendant is rejected with 400.
    const cycle = await app.inject({
      method: "POST",
      url: `/api/binder/items/${rootId}/move`,
      headers,
      payload: { parentId: grandId },
    });
    expect(cycle.statusCode).toBe(400);

    // Reorder the root-level siblings: note (now under child) vs root... reorder note to position 1 under child.
    const reordered = await app.inject({
      method: "POST",
      url: `/api/binder/items/${noteId}/reorder`,
      headers,
      payload: { position: 1 },
    });
    expect(reordered.statusCode).toBe(200);

    // Delete parent without cascade → 400; with cascade → subtree gone.
    const blocked = await app.inject({
      method: "DELETE",
      url: `/api/binder/items/${rootId}`,
      headers,
    });
    expect(blocked.statusCode).toBe(400);

    const cascaded = await app.inject({
      method: "DELETE",
      url: `/api/binder/items/${rootId}?cascade=true`,
      headers,
    });
    expect(cascaded.statusCode).toBe(200);

    const tree = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/binder/tree`,
      headers,
    });
    const remaining = (await tree.json()).items;
    expect(remaining).toHaveLength(0);
    await app.close();
  });

  it("returns 404 for cross-user tree access", async () => {
    const { app, container } = makeServer();
    const admin = await adminToken(container);
    const member = await memberToken(app, admin);

    const book = await app.inject({
      method: "POST",
      url: "/api/books",
      headers: { authorization: `Bearer ${admin}` },
      payload: { title: "Private book" },
    });
    const bookId = (await book.json()).book.id;
    const item = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/binder/items`,
      headers: { authorization: `Bearer ${admin}` },
      payload: { kind: "note", title: "Private note" },
    });
    const itemId = (await item.json()).item.id;

    const crossTree = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/binder/tree`,
      headers: { authorization: `Bearer ${member}` },
    });
    expect(crossTree.statusCode).toBe(404);

    const crossPatch = await app.inject({
      method: "PATCH",
      url: `/api/binder/items/${itemId}`,
      headers: { authorization: `Bearer ${member}` },
      payload: { title: "hacked" },
    });
    expect(crossPatch.statusCode).toBe(404);

    const crossDelete = await app.inject({
      method: "DELETE",
      url: `/api/binder/items/${itemId}`,
      headers: { authorization: `Bearer ${member}` },
    });
    expect(crossDelete.statusCode).toBe(404);
    await app.close();
  });

  it("persists the tree across restarts", async () => {
    const dir = mkdtempSync(join(tmpdir(), "binder-persist-"));
    dirs.push(dir);
    const dbPath = join(dir, "binder.db");

    const first = makeServer(dbPath);
    const token = await adminToken(first.container);
    const headers = { authorization: `Bearer ${token}` };
    const book = await first.app.inject({
      method: "POST",
      url: "/api/books",
      headers,
      payload: { title: "Persisted" },
    });
    const bookId = (await book.json()).book.id;
    await first.app.inject({
      method: "POST",
      url: `/api/books/${bookId}/binder/items`,
      headers,
      payload: { kind: "folder", title: "Folder" },
    });
    await first.app.close();

    const second = makeServer(dbPath);
    const tree = await second.app.inject({
      method: "GET",
      url: `/api/books/${bookId}/binder/tree`,
      headers,
    });
    expect((await tree.json()).items).toHaveLength(1);
    await second.app.close();
  });

  it("runs AI text actions without mutating the document", async () => {
    class FailingProvider implements LlmProvider {
      async complete(): Promise<LlmResponse> {
        throw new LlmProviderError("provider down", "provider_error");
      }
    }
    const { app, container } = makeServer();
    const token = await adminToken(container);
    const headers = { authorization: `Bearer ${token}` };

    const book = await app.inject({
      method: "POST",
      url: "/api/books",
      headers,
      payload: { title: "AI book" },
    });
    const bookId = (await book.json()).book.id;
    const doc = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/binder/items`,
      headers,
      payload: { kind: "document", title: "Chapter 1" },
    });
    const docId = (await doc.json()).item.id;
    await app.inject({
      method: "PATCH",
      url: `/api/binder/items/${docId}`,
      headers,
      payload: { content: "original content" },
    });

    for (const action of ["generate", "continue", "rewrite", "critique"] as const) {
      const res = await app.inject({
        method: "POST",
        url: `/api/binder/items/${docId}/ai`,
        headers,
        payload: { action },
      });
      expect(res.statusCode).toBe(200);
      expect((await res.json()).candidate).toContain("[fake-suggestion]");
    }

    // The document content is untouched until an explicit save.
    const tree = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/binder/tree`,
      headers,
    });
    const item = (await tree.json()).items[0];
    expect(item.content).toBe("original content");
    await app.close();

    // Provider failures map to 502, not 500.
    const failing = makeServer(":memory:", new FailingProvider());
    const failingToken = await adminToken(failing.container);
    const failingHeaders = { authorization: `Bearer ${failingToken}` };
    const failingBook = await failing.app.inject({
      method: "POST",
      url: "/api/books",
      headers: failingHeaders,
      payload: { title: "Failing" },
    });
    const failingBookId = (await failingBook.json()).book.id;
    const failingDoc = await failing.app.inject({
      method: "POST",
      url: `/api/books/${failingBookId}/binder/items`,
      headers: failingHeaders,
      payload: { kind: "document", title: "D" },
    });
    const failingDocId = (await failingDoc.json()).item.id;
    const providerError = await failing.app.inject({
      method: "POST",
      url: `/api/binder/items/${failingDocId}/ai`,
      headers: failingHeaders,
      payload: { action: "continue" },
    });
    expect(providerError.statusCode).toBe(502);
    await failing.app.close();
  });
});
