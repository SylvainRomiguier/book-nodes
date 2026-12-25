import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

/**
 * Applies numbered migration files in order. Migrations are written to be
 * idempotent (CREATE TABLE/INDEX IF NOT EXISTS), so running them on every
 * boot is safe.
 */
export function runMigrations(db: DatabaseSync, dir: string): void {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const file of files) {
    db.exec(readFileSync(join(dir, file), "utf8"));
  }
}
