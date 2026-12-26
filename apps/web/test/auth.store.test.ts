import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useAuthStore } from "../src/stores/auth";
import { getToken, setToken, ApiError } from "../src/api/client";

function mockFetch(status: number, body: unknown): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

/** Minimal localStorage stand-in: the test environment does not provide one. */
function memoryStorage(): Storage & { clear(): void } {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("localStorage", memoryStorage());
  setToken(null);
  setActivePinia(createPinia());
});

describe("auth store", () => {
  it("stores the token on successful login and clears it on logout", async () => {
    mockFetch(200, { token: "tok" });
    const auth = useAuthStore();
    await auth.login("root", "pw");
    expect(auth.isAuthenticated).toBe(true);
    expect(getToken()).toBe("tok");
    expect(localStorage.getItem("bn-token")).toBe("tok");

    auth.logout();
    expect(auth.isAuthenticated).toBe(false);
    expect(localStorage.getItem("bn-token")).toBeNull();
  });

  it("surfaces 401 as an ApiError and keeps the user logged out", async () => {
    mockFetch(401, { error: "Not authenticated" });
    const auth = useAuthStore();
    await expect(auth.login("root", "wrong")).rejects.toThrow(ApiError);
    expect(auth.isAuthenticated).toBe(false);
  });

  it("accepts an invite and becomes authenticated", async () => {
    mockFetch(200, { token: "tok" });
    const auth = useAuthStore();
    await auth.acceptInvite("raw", "new-pw");
    expect(auth.isAuthenticated).toBe(true);
  });
});
