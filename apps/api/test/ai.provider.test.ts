import { describe, expect, it, afterEach } from "vitest";
import { OpenAiCompatibleProvider } from "../src/infrastructure/ai/openai-compatible-provider.js";
import { LlmProviderError } from "../src/domain/ai/llm-provider.js";
import { startMockOpenAi, type MockOpenAi } from "./support/mock-openai.js";
import { buildServer } from "../src/presentation/http/server.js";
import { buildContainer } from "../src/container.js";
import { MIGRATIONS_DIR } from "../src/config/paths.js";

const mocks: MockOpenAi[] = [];

afterEach(async () => {
  while (mocks.length) await mocks.pop()!.close();
});

function mock(options: Parameters<typeof startMockOpenAi>[0] = {}): Promise<MockOpenAi> {
  return startMockOpenAi(options).then((m) => {
    mocks.push(m);
    return m;
  });
}

function provider(baseUrl: string, extra: { apiKey?: string; timeoutMs?: number } = {}): OpenAiCompatibleProvider {
  return new OpenAiCompatibleProvider({
    baseUrl,
    model: "test-model",
    apiKey: extra.apiKey,
    timeoutMs: extra.timeoutMs ?? 5000,
  });
}

describe("OpenAiCompatibleProvider", () => {
  it("swaps servers by configuration alone", async () => {
    const a = await mock({ content: "answer-from-A" });
    const b = await mock({ content: "answer-from-B" });

    const respA = await provider(a.baseUrl).complete({ messages: [{ role: "user", content: "hi" }] });
    const respB = await provider(b.baseUrl).complete({ messages: [{ role: "user", content: "hi" }] });

    expect(respA.content).toBe("answer-from-A");
    expect(respB.content).toBe("answer-from-B");
    expect(a.requests[0]?.body.model).toBe("test-model");
    expect(a.requests[0]?.body.messages).toEqual([{ role: "user", content: "hi" }]);
  });

  it("retries once on 5xx and surfaces a typed error", async () => {
    const server = await mock({ status: 500 });
    const error = await provider(server.baseUrl).complete({ messages: [] }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LlmProviderError);
    expect((error as LlmProviderError).code).toBe("server_error");
    expect(server.requests).toHaveLength(2);
  });

  it("does not retry on 4xx", async () => {
    const server = await mock({ status: 400 });
    const error = await provider(server.baseUrl).complete({ messages: [] }).catch((e: unknown) => e);
    expect((error as LlmProviderError).code).toBe("client_error");
    expect(server.requests).toHaveLength(1);
  });

  it("maps timeouts to a typed error", async () => {
    const server = await mock({ content: "slow", delayMs: 300 });
    const error = await provider(server.baseUrl, { timeoutMs: 40 })
      .complete({ messages: [] })
      .catch((e: unknown) => e);
    expect((error as LlmProviderError).code).toBe("timeout");
  });

  it("flags malformed payloads", async () => {
    const server = await mock({ payload: { choices: [] } });
    const error = await provider(server.baseUrl).complete({ messages: [] }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LlmProviderError);
    expect((error as LlmProviderError).code).toBe("malformed_response");
  });

  it("never logs or leaks the API key", async () => {
    const server = await mock({ status: 500 });
    const logs: string[] = [];
    const orig = console.error;
    console.error = (...args: unknown[]) => logs.push(args.map(String).join(" "));
    try {
      await provider(server.baseUrl, { apiKey: "sk-secret-xyz" })
        .complete({ messages: [] })
        .catch(() => undefined);
    } finally {
      console.error = orig;
    }
    // The key was sent as a bearer token...
    expect(server.requests[0]?.authorization).toBe("Bearer sk-secret-xyz");
    // ...but never appears in any log line or error message.
    expect(logs.join(" ")).not.toContain("sk-secret-xyz");
  });
});

describe("AI round-trips over HTTP against a mock server", () => {
  it("serves scaffold suggestions and binder actions from the configured server", async () => {
    const mockServer = await mock({ content: "real-round-trip" });
    const container = buildContainer({
      databasePath: ":memory:",
      jwtSecret: "ai-http-secret-0123456789abcdef",
      migrationsDir: MIGRATIONS_DIR,
      llm: provider(mockServer.baseUrl, { apiKey: "sk-http-key" }),
    });
    const app = buildServer(container);

    await container.bootstrapAdmin.execute({ login: "root", password: "pw-pw-pw-pw" });
    const token = await container.authenticateUser.execute({ login: "root", password: "pw-pw-pw-pw" });
    const headers = { authorization: `Bearer ${token}` };

    // Binder AI action round-trip.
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
      payload: { kind: "document", title: "Chapter" },
    });
    const docId = (await doc.json()).item.id;

    const ai = await app.inject({
      method: "POST",
      url: `/api/binder/items/${docId}/ai`,
      headers,
      payload: { action: "continue" },
    });
    expect(ai.statusCode).toBe(200);
    expect((await ai.json()).candidate).toBe("real-round-trip");

    // Scaffold suggestion round-trip.
    const scaffold = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold`,
      headers,
      payload: { methodSlug: "save-the-cat" },
    });
    expect(scaffold.statusCode).toBe(200);

    const state = await app.inject({
      method: "GET",
      url: `/api/books/${bookId}/scaffold`,
      headers,
    });
    expect(state.statusCode).toBe(200);

    const methodRes = await app.inject({
      method: "GET",
      url: "/api/methods/save-the-cat",
      headers,
    });
    const { method } = await methodRes.json();
    const aiStep = method.steps.find((s: { suggestWithAi?: boolean }) => s.suggestWithAi);
    expect(aiStep).toBeDefined();

    const suggest = await app.inject({
      method: "POST",
      url: `/api/books/${bookId}/scaffold/suggest`,
      headers,
      payload: { stepKey: aiStep.key },
    });
    expect(suggest.statusCode).toBe(200);
    expect((await suggest.json()).suggestion).toBe("real-round-trip");

    // The mock server saw the configured model and a bearer token.
    expect(mockServer.requests[0]?.body.model).toBe("test-model");
    expect(mockServer.requests[0]?.authorization).toBe("Bearer sk-http-key");
    await app.close();
  });
});
