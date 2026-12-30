import { rmSync } from "node:fs";
import { describe, expect, it, afterEach } from "vitest";
import { RunTextAction } from "../src/application/binder/ai-actions.js";
import { FakeLlmProvider } from "../src/infrastructure/ai/fake-llm-provider.js";
import { InvalidTargetWordsError } from "../src/domain/binder/errors.js";
import { BinderItem } from "../src/domain/binder/binder-item.js";
import type { BinderRepository } from "../src/domain/binder/ports.js";
import { buildServer } from "../src/presentation/http/server.js";
import { buildContainer } from "../src/container.js";
import { MIGRATIONS_DIR } from "../src/config/paths.js";
import type { LlmProvider } from "../src/domain/ai/llm-provider.js";

const SECRET = "***";
const dirs: string[] = [];

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

function makeItem(content: string | null): BinderItem {
  const item = BinderItem.create({
    id: "item-1",
    bookId: "book-1",
    userId: "user-1",
    parentId: null,
    kind: "document",
    title: "Chapter one",
    order: 1,
    now: new Date("2026-12-26T00:00:00Z"),
  });
  item.content = content;
  return item;
}

function stubBinder(item: BinderItem | null): BinderRepository {
  return {
    listByBook: async () => (item === null ? [] : [item]),
    findById: async (_userId: string, id: string) => (item !== null && item.id === id ? item : null),
    save: async () => undefined,
    delete: async () => undefined,
  };
}

function userPrompt(llm: FakeLlmProvider): string {
  return llm.calls[0]!.messages.at(-1)!.content;
}

describe("RunTextAction expand (use-case level)", () => {
  it("puts the word target and the base text in the prompt, and budgets maxTokens", async () => {
    const llm = new FakeLlmProvider();
    const action = new RunTextAction(llm, stubBinder(makeItem("a storm gathers over the harbour")));
    const candidate = await action.execute({
      userId: "user-1",
      itemId: "item-1",
      action: "expand",
      targetWords: 500,
    });
    expect(candidate).toContain("[fake-suggestion]");
    expect(userPrompt(llm)).toContain("500");
    expect(userPrompt(llm)).toContain("a storm gathers over the harbour");
    expect(llm.calls[0]!.maxTokens).toBe(750); // 500 * 1.5, within [512, 4096]
  });

  it("defaults to 300 words when targetWords is omitted", async () => {
    const llm = new FakeLlmProvider();
    const action = new RunTextAction(llm, stubBinder(makeItem("base")));
    await action.execute({ userId: "user-1", itemId: "item-1", action: "expand" });
    expect(userPrompt(llm)).toContain("300");
    expect(llm.calls[0]!.maxTokens).toBe(512); // 450 clamped up to the floor
  });

  it("clamps maxTokens at 4096 for very long targets", async () => {
    const llm = new FakeLlmProvider();
    const action = new RunTextAction(llm, stubBinder(makeItem("base")));
    await action.execute({ userId: "user-1", itemId: "item-1", action: "expand", targetWords: 5000 });
    expect(llm.calls[0]!.maxTokens).toBe(4096); // 7500 clamped down
  });

  it("prefers the selection over the document content", async () => {
    const llm = new FakeLlmProvider();
    const action = new RunTextAction(llm, stubBinder(makeItem("document content")));
    await action.execute({
      userId: "user-1",
      itemId: "item-1",
      action: "expand",
      selection: "selected base",
      targetWords: 100,
    });
    expect(userPrompt(llm)).toContain("selected base");
    expect(userPrompt(llm)).not.toContain("document content");
  });

  it("rejects out-of-range, non-integer, and misplaced targetWords", async () => {
    const llm = new FakeLlmProvider();
    const action = new RunTextAction(llm, stubBinder(makeItem("base")));
    for (const targetWords of [24, 5001, 100.5]) {
      await expect(
        action.execute({ userId: "user-1", itemId: "item-1", action: "expand", targetWords }),
      ).rejects.toBeInstanceOf(InvalidTargetWordsError);
    }
    await expect(
      action.execute({ userId: "user-1", itemId: "item-1", action: "continue", targetWords: 300 }),
    ).rejects.toBeInstanceOf(InvalidTargetWordsError);
    expect(llm.calls).toHaveLength(0);
  });

  it("leaves the other actions' token budget untouched", async () => {
    const llm = new FakeLlmProvider();
    const action = new RunTextAction(llm, stubBinder(makeItem("base")));
    await action.execute({ userId: "user-1", itemId: "item-1", action: "continue" });
    expect(llm.calls[0]!.maxTokens).toBeUndefined();
  });
});

describe("expand over HTTP", () => {
  function makeServer(llm?: LlmProvider) {
    const container = buildContainer({
      databasePath: ":memory:",
      jwtSecret: SECRET,
      migrationsDir: MIGRATIONS_DIR,
      llm,
    });
    return { app: buildServer(container), container };
  }

  async function setup(llm?: LlmProvider) {
    const { app, container } = makeServer(llm);
    await container.bootstrapAdmin.execute({ login: "root", password: "pw-pw-pw-pw" });
    const token = await container.authenticateUser.execute({ login: "root", password: "pw-pw-pw-pw" });
    const headers = { authorization: `Bearer ${token}` };
    const book = await app.inject({
      method: "POST",
      url: "/api/books",
      headers,
      payload: { title: "Expand book" },
    });
    const bookId = (await book.json()).book.id;
    const doc = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/binder/items`,
      headers,
      payload: { kind: "document", title: "D" },
    });
    const docId = (await doc.json()).item.id;
    // The create route takes no content; seed it through the update route.
    await app.inject({
      method: "PATCH",
      url: `/api/binder/items/${docId}`,
      headers,
      payload: { content: "base text" },
    });
    return { app, headers, bookId, docId };
  }

  it("returns a candidate for a valid expand request", async () => {
    const llm = new FakeLlmProvider();
    const { app, headers, docId } = await setup(llm);
    const res = await app.inject({
      method: "POST",
      url: `/api/binder/items/${docId}/ai`,
      headers,
      payload: { action: "expand", targetWords: 400 },
    });
    expect(res.statusCode).toBe(200);
    expect((await res.json()).candidate).toContain("[fake-suggestion]");
    expect(userPrompt(llm)).toContain("400");
    await app.close();
  });

  it("accepts expand without targetWords (300 default)", async () => {
    const { app, headers, docId } = await setup(new FakeLlmProvider());
    const res = await app.inject({
      method: "POST",
      url: `/api/binder/items/${docId}/ai`,
      headers,
      payload: { action: "expand" },
    });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it("rejects invalid targetWords and misplaced targetWords with 400", async () => {
    const { app, headers, docId } = await setup(new FakeLlmProvider());
    const bad = [
      { action: "expand", targetWords: 10 },
      { action: "expand", targetWords: 10_000 },
      { action: "expand", targetWords: 50.5 },
      { action: "continue", targetWords: 300 },
    ];
    for (const payload of bad) {
      const res = await app.inject({
        method: "POST",
        url: `/api/binder/items/${docId}/ai`,
        headers,
        payload,
      });
      expect(res.statusCode).toBe(400);
    }
    await app.close();
  });

  it("keeps the assistive contract: content untouched until explicit save", async () => {
    const { app, headers, bookId, docId } = await setup(new FakeLlmProvider());
    await app.inject({
      method: "POST",
      url: `/api/binder/items/${docId}/ai`,
      headers,
      payload: { action: "expand", targetWords: 100 },
    });
    const tree = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/binder/tree`,
      headers,
    });
    const item = (await tree.json()).items.find((i: { id: string }) => i.id === docId);
    expect(item.content).toBe("base text");
    await app.close();
  });
});