import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOMAIN_DIR = new URL("../src/domain", import.meta.url).pathname;

function tsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...tsFiles(full));
    else if (entry.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("hexagonal boundary: the domain layer is self-contained", () => {
  it("imports nothing external (no frameworks, drivers, or providers)", () => {
    const offenders: string[] = [];
    for (const file of tsFiles(DOMAIN_DIR)) {
      const source = readFileSync(file, "utf8");
      const specifiers = [...source.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1] as string);
      for (const spec of specifiers) {
        if (!spec.startsWith(".")) offenders.push(`${file}: ${spec}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
