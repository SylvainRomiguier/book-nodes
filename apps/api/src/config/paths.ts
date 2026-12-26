import { fileURLToPath } from "node:url";

/** Absolute path to the SQL migrations directory (apps/api/migrations). */
export const MIGRATIONS_DIR = fileURLToPath(new URL("../../migrations", import.meta.url));

/** Absolute path to the method catalog fixtures (apps/api/src/methods/catalog). */
export const CATALOG_DIR = fileURLToPath(new URL("../methods/catalog", import.meta.url));
