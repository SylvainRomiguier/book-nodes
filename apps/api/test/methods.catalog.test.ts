import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadCatalog } from "../src/methods/catalog/loader.js";
import { CATALOG_DIR } from "../src/config/paths.js";

describe("catalog step examples", () => {
  it("every step of every shipped method has a non-blank example of at most 280 characters", () => {
    for (const method of loadCatalog(CATALOG_DIR)) {
      for (const step of method.steps) {
        expect(step.example, `${method.slug}/${step.key}: example must be non-blank`).toBeTruthy();
        expect(step.example.trim().length, `${method.slug}/${step.key}: example must be non-blank`).toBeGreaterThan(0);
        expect(step.example.length, `${method.slug}/${step.key}: example must be at most 280 characters`).toBeLessThanOrEqual(280);
      }
    }
  });

  it("no fixture uses the removed suggestWithAi flag", () => {
    for (const method of loadCatalog(CATALOG_DIR)) {
      for (const step of method.steps) {
        expect(step, `${method.slug}/${step.key}: suggestWithAi must be removed`).not.toHaveProperty("suggestWithAi");
      }
    }
  });
});

describe("method catalog loader", () => {
  it("loads and validates the five shipped fixtures", () => {
    const methods = loadCatalog(CATALOG_DIR);
    const slugs = methods.map((m) => m.slug).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    expect(slugs).toEqual([
      "heroes-journey",
      "save-the-cat",
      "seven-point",
      "snowflake",
      "story-circle",
    ]);
    const stc = methods.find((m) => m.slug === "save-the-cat");
    expect(stc?.steps).toHaveLength(15);
    const hj = methods.find((m) => m.slug === "heroes-journey");
    expect(hj?.steps).toHaveLength(12);
    const sc = methods.find((m) => m.slug === "story-circle");
    expect(sc?.steps).toHaveLength(8);
    const sp = methods.find((m) => m.slug === "seven-point");
    expect(sp?.steps).toHaveLength(7);
    const snow = methods.find((m) => m.slug === "snowflake");
    expect(snow?.steps).toHaveLength(4);
  });

  it("fails loudly on an invalid fixture", () => {
    const dir = mkdtempSync(join(tmpdir(), "catalog-bad-"));
    try {
      writeFileSync(
        join(dir, "broken.json"),
        JSON.stringify({ id: "broken", slug: "broken", name: "Broken", description: "x", steps: [] }),
      );
      expect(() => loadCatalog(dir)).toThrow(/failed validation|duplicate step key|empty/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails loudly on duplicate step keys", () => {
    const dir = mkdtempSync(join(tmpdir(), "catalog-dup-"));
    try {
      writeFileSync(
        join(dir, "dup.json"),
        JSON.stringify({
          id: "dup",
          slug: "dup",
          name: "Dup",
          description: "x",
          steps: [
            { key: "a", title: "A", guidance: "g", example: "Example for A.", input: { type: "text", required: true } },
            { key: "a", title: "A2", guidance: "g", example: "Example for A2.", input: { type: "text", required: true } },
          ],
        }),
      );
      expect(() => loadCatalog(dir)).toThrow(/duplicate step key/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
