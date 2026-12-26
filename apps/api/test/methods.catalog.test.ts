import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadCatalog } from "../src/methods/catalog/loader.js";
import { CATALOG_DIR } from "../src/config/paths.js";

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
            { key: "a", title: "A", guidance: "g", input: { type: "text", required: true } },
            { key: "a", title: "A2", guidance: "g", input: { type: "text", required: true } },
          ],
        }),
      );
      expect(() => loadCatalog(dir)).toThrow(/duplicate step key/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
