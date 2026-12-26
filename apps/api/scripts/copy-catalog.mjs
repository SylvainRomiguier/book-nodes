import { cpSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

// tsc emits JS but never copies non-TS assets; the method catalog fixtures
// must sit next to dist/ so CATALOG_DIR resolves in production builds.
// Only .json files are copied: loader.js comes from tsc and must survive.
const root = fileURLToPath(new URL("..", import.meta.url));
const src = `${root}src/methods/catalog`;
const dest = `${root}dist/methods/catalog`;

mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true, filter: (path) => path.endsWith(".json") });
console.log("catalog fixtures copied to dist/methods/catalog");
