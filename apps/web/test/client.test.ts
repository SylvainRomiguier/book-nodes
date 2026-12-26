import { describe, expect, it, vi } from "vitest";
import { fetchHealth } from "../src/api/client";

describe("api client", () => {
  it("validates the health payload through the shared schema", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ status: "ok" }))),
    );
    await expect(fetchHealth()).resolves.toEqual({ status: "ok" });
    vi.unstubAllGlobals();
  });

  it("throws on a non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 500 })),
    );
    await expect(fetchHealth()).rejects.toThrow(/500/);
    vi.unstubAllGlobals();
  });
});
