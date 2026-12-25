import { describe, expect, it } from "vitest";
import { buildServer } from "../src/presentation/http/server.js";
import { buildContainer } from "../src/container.js";
import { MIGRATIONS_DIR } from "../src/config/paths.js";

function makeServer() {
  const container = buildContainer({
    databasePath: ":memory:",
    jwtSecret: "health-test-secret-0123456789",
    migrationsDir: MIGRATIONS_DIR,
  });
  return buildServer(container);
}

describe("GET /api/health", () => {
  it("returns ok", async () => {
    const app = makeServer();
    try {
      const res = await app.inject({ method: "GET", url: "/api/health" });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ status: "ok" });
    } finally {
      await app.close();
    }
  });
});
