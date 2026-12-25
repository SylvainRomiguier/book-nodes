import { describe, expect, it } from "vitest";
import { buildServer } from "../src/presentation/http/server.js";

describe("GET /api/health", () => {
  it("returns ok", async () => {
    const app = buildServer();
    try {
      const res = await app.inject({ method: "GET", url: "/api/health" });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ status: "ok" });
    } finally {
      await app.close();
    }
  });
});
