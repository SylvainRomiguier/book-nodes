import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useScaffoldStore } from "../src/stores/scaffold";

const session = {
  id: "s1",
  bookId: "b1",
  userId: "u1",
  methodId: "save-the-cat",
  currentStepKey: "setup",
  answers: [],
  status: "in-progress",
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.unstubAllGlobals();
});

describe("scaffold store", () => {
  it("sets lastSuggestion on suggest and clears it on answer", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/suggest")) {
        return new Response(JSON.stringify({ suggestion: "a candidate" }), { status: 200 });
      }
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ session }), { status: 200 });
      }
      return new Response(JSON.stringify({ session, answers: [], artifacts: [] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const scaffold = useScaffoldStore();
    await scaffold.suggest("b1", "opening-image");
    expect(scaffold.lastSuggestion).toBe("a candidate");

    await scaffold.answer("b1", "opening-image", "my answer");
    expect(scaffold.lastSuggestion).toBeNull();
  });
});
