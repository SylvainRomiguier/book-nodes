import { describe, expect, it, vi } from "vitest";
import { LmStudioProvider } from "../src/infrastructure/ai/lmstudio-provider.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

const okBody = {
  model_instance_id: "meta/muse-glimmer-1.5",
  output: [
    { type: "reasoning", content: "thinking..." },
    { type: "message", content: "a candidate" },
  ],
};

describe("LmStudioProvider", () => {
  it("sends system_prompt + text input with reasoning low and returns message items only", async () => {
    const fetchMock = vi.fn((_input: string | URL, _init?: RequestInit) => Promise.resolve(jsonResponse(okBody)));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new LmStudioProvider({
      baseUrl: "http://127.0.0.1:1234",
      model: "meta/muse-glimmer-1.5",
      reasoning: "low",
      timeoutMs: 60_000,
    });

    const response = await provider.complete({
      messages: [
        { role: "system", content: "be brief" },
        { role: "user", content: "write a candidate" },
      ],
    });

    expect(response.content).toBe("a candidate");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("http://127.0.0.1:1234/api/v1/chat");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toMatchObject({
      model: "meta/muse-glimmer-1.5",
      system_prompt: "be brief",
      reasoning: "low",
      store: false,
    });
    expect(body.input).toEqual([{ type: "text", content: "write a candidate" }]);
    vi.unstubAllGlobals();
  });

  it("retries once on 5xx and surfaces a typed error on 4xx", async () => {
    const fetchMock = vi
      .fn((_input: string | URL, _init?: RequestInit) => Promise.resolve(jsonResponse(okBody)))
      .mockResolvedValueOnce(jsonResponse({}, 500));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new LmStudioProvider({
      baseUrl: "http://127.0.0.1:1234",
      model: "m",
      reasoning: "low",
      timeoutMs: 60_000,
    });
    await expect(
      provider.complete({ messages: [{ role: "user", content: "hi" }] }),
    ).resolves.toMatchObject({ content: "a candidate" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const fetchBad = vi.fn(async () => jsonResponse({ error: { message: "bad" } }, 400));
    vi.stubGlobal("fetch", fetchBad);
    await expect(
      provider.complete({ messages: [{ role: "user", content: "hi" }] }),
    ).rejects.toMatchObject({ code: "client_error" });
    expect(fetchBad).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("flags responses without message items as malformed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ output: [{ type: "reasoning", content: "x" }] })));
    const provider = new LmStudioProvider({
      baseUrl: "http://127.0.0.1:1234",
      model: "m",
      reasoning: "low",
      timeoutMs: 60_000,
    });
    await expect(
      provider.complete({ messages: [{ role: "user", content: "hi" }] }),
    ).rejects.toMatchObject({ code: "malformed_response" });
    vi.unstubAllGlobals();
  });
});
