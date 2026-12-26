/**
 * Dev-only visual check for the web UI — see AGENTS.md, "Visual UI
 * verification".
 *
 * Drives a headless Chrome exposing port 9222 (launch it with
 * `google-chrome --headless=new --no-sandbox --remote-debugging-port=9222
 * --user-data-dir=/tmp/bn-chrome-profile about:blank`) and writes full-page
 * screenshots of every view. puppeteer-core is loaded from the pi-to-chrome
 * extension install; the argon2 hasher from apps/api.
 *
 * Usage:
 *   node scripts/visual-check.mjs --seed      # ensure test user + demo book
 *   node scripts/visual-check.mjs [outDir]   # screenshot every view
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const extensionRequire = createRequire(
  "/home/sylvain/.pi/agent/npm/node_modules/pi-to-chrome/index.ts",
);
const apiRequire = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
);

const puppeteer = extensionRequire("puppeteer-core");

const WEB_URL = process.env.WEB_URL ?? "http://localhost:5174";
const API_URL = process.env.API_URL ?? "http://localhost:3000";
const TOKEN_FILE = "/tmp/bn-token";
const BOOK_FILE = "/tmp/bn-book-id";

const PAGES = [
  { name: "login", path: "/login", auth: false },
  { name: "join", path: "/join", auth: false },
  { name: "books", path: "/books", auth: true },
  { name: "manuscript", path: null, auth: true }, // filled from BOOK_FILE
  { name: "scaffold", path: null, auth: true },
];

/** Idempotent: creates the `uitest` admin and a demo book when missing. */
async function seed() {
  const dbPath = fileURLToPath(new URL("../apps/api/data/book-nodes.db", import.meta.url));
  const db = new DatabaseSync(dbPath);
  const existing = db.prepare("SELECT id FROM users WHERE login = ?").get("uitest");
  if (existing === undefined) {
    const hash = await apiRequire("@node-rs/argon2").hash("uitest-password-1");
    db.prepare(
      "INSERT INTO users (id, login, password_hash, role, status, created_at) VALUES (?, ?, ?, 'admin', 'active', ?)",
    ).run("00000000-0000-4000-8000-000000000001", "uitest", hash, new Date().toISOString());
  }
  db.close();

  const loginRes = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ login: "uitest", password: "uitest-password-1" }),
  });
  if (!loginRes.ok) throw new Error(`login failed: ${loginRes.status}`);
  const { token } = await loginRes.json();
  const auth = { authorization: `Bearer ${token}` };

  const booksRes = await fetch(`${API_URL}/api/books`, { headers: auth });
  const { books } = await booksRes.json();
  let book = books.find((b) => b.title === "The Lighthouse Keeper");
  if (book === undefined) {
    const createRes = await fetch(`${API_URL}/api/books`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ title: "The Lighthouse Keeper" }),
    });
    book = (await createRes.json()).book;
    for (const body of [
      { kind: "folder", title: "Act I" },
      { kind: "folder", title: "Characters" },
      { kind: "note", title: "Plot threads" },
    ]) {
      await fetch(`${API_URL}/api/books/${book.id}/binder/items`, {
        method: "POST",
        headers: { ...auth, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    }
    await fetch(`${API_URL}/api/books/${book.id}/scaffold`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ methodSlug: "save-the-cat" }),
    });
  }

  const { writeFileSync } = await import("node:fs");
  writeFileSync(TOKEN_FILE, token);
  writeFileSync(BOOK_FILE, book.id);
  console.log(`seeded: uitest user + book ${book.id}`);
}

async function shoot(outDir) {
  const { mkdirSync, readFileSync } = await import("node:fs");
  mkdirSync(outDir, { recursive: true });
  const token = readFileSync(TOKEN_FILE, "utf8").trim();
  const bookId = readFileSync(BOOK_FILE, "utf8").trim();

  const browser = await puppeteer.connect({
    browserURL: "http://127.0.0.1:9222",
    defaultViewport: { width: 1280, height: 900, deviceScaleFactor: 2 },
  });
  for (const p of PAGES) {
    const path = p.path ?? `/books/${bookId}/${p.name}`;
    const page = await browser.newPage();
    if (p.auth) {
      await page.evaluateOnNewDocument((t) => {
        window.localStorage.setItem("bn-token", t);
      }, token);
    }
    await page.goto(WEB_URL + path, { waitUntil: "networkidle0", timeout: 20000 });
    await new Promise((resolve) => setTimeout(resolve, 600));
    await page.screenshot({ path: `${outDir}/${p.name}.png`, fullPage: true });
    console.log("shot", p.name);
    await page.close();
  }
  browser.disconnect();
}

const [first] = process.argv.slice(2);
try {
  if (first === "--seed") await seed();
  else await shoot(first ?? "/tmp/shots");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}