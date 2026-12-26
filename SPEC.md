# Spec: book-nodes (project-wide)

**Status:** proposed — pending owner review.
**Intent source:** `docs/intent/book-nodes.md` (confirmed 2026-12-25).
**Capability map:** `CAPABILITY-MAP.md` (approved 2026-12-25).

## Objective

A Scrivener-like novel-writing application for a small, trusted group of
isolated users. Story-structure methods are data-driven, guided scaffolds that
walk the user step by step and generate the book's skeleton; the binder holds
the manuscript; AI is assistive-only (suggest, generate, continue, rewrite,
critique on user-selected text) via an OpenAI-compatible provider interface
with LM Studio as the first adapter.

Success is defined per module in `SPEC-<id>.md`; the project-wide bar:
a user can create a book, pick a method, be guided through its scaffold, write
the manuscript in the binder, persist multiple books in progress, and receive
AI assistance from a local LM Studio instance — all with per-user isolation.

## Tech stack

- **Runtime:** Node.js 22+, TypeScript strict everywhere (`any` only with an
  inline justification).
- **Backend:** Fastify 5, `node:sqlite` built-in module (synchronous;
  chosen over `better-sqlite3` on Node 27 alpha — zero native deps; SQL kept
  portable for a later Postgres migration), `argon2id` password hashing,
  `jose` for JWT (HS256), `zod` for input validation at the HTTP boundary.
- **Frontend:** Vue 3 (`<script setup>` + Composition API), Vite, Pinia,
  vue-router. English-only UI.
- **Monorepo:** pnpm workspaces — `apps/api`, `apps/web`, `packages/shared`
  (DTO types and validation schemas shared by both apps).
- **Tests:** Vitest. Domain logic is developed test-first.

## Commands

All commands run from the repo root:

```bash
pnpm install          # install workspace dependencies
pnpm dev              # run api + web dev servers in parallel
pnpm dev:api          # Fastify dev server (tsx watch)
pnpm dev:web          # Vite dev server
pnpm build            # build all workspaces
pnpm test             # run all Vitest suites
pnpm test -- --coverage
pnpm lint             # ESLint across workspaces
pnpm lint:fix         # ESLint with --fix
pnpm typecheck        # tsc --noEmit in all workspaces
pnpm create-admin      # bootstrap the first admin account (CLI, password prompt)
```

API dev server listens on `http://localhost:3000` (port via `PORT` env).
Web dev server proxies `/api` to the API server (Vite proxy config).

## Project structure

```text
AGENTS.md                  → AI-agent contract (read first)
CAPABILITY-MAP.md          → approved module map (index of specs)
SPEC.md                    → this file (project-wide spec)
SPEC-<id>.md               → per-module specs
docs/intent/               → confirmed statements of intent
apps/api/
  src/domain/              → entities, value objects, ports (interfaces),
                            domain services. PURE TypeScript: no framework,
                            no driver, no HTTP imports.
  src/application/         → use cases orchestrating domain objects through ports
  src/infrastructure/      → adapters: sqlite persistence, jwt, argon2,
                            llm (openai-compatible), clock, id generation
  src/presentation/        → Fastify routes, controllers, auth middleware,
                            zod schemas, domain-error → HTTP translation
  src/config/              → env parsing, typed config object
  test/                    → unit (domain), integration (repos, HTTP via
                            fastify.inject)
apps/web/
  src/api/                 → typed fetch client (uses packages/shared DTOs)
  src/stores/              → Pinia stores
  src/views/               → route-level components
  src/components/           → reusable UI
  src/router/              → routes + auth guard
  test/
packages/shared/
  src/                     → DTO types + zod schemas shared by api and web
```

Dependency direction inside `apps/api`: `presentation → application → domain`;
`infrastructure` implements domain ports and may depend on the domain, never
the reverse. `apps/web` depends only on `packages/shared` contracts.

## Code style

One slice of the hexagonal pattern, showing where each piece lives:

```ts
// apps/api/src/domain/books/book.repository.ts — PORT (pure, no framework)
export interface BookRepository {
  listByUser(userId: UserId): Promise<Book[]>;
  save(book: Book): Promise<void>;
}

// apps/api/src/infrastructure/persistence/sqlite-book.repository.ts — ADAPTER
export class SqliteBookRepository implements BookRepository {
  constructor(private readonly db: Database) {}
  async listByUser(userId: UserId): Promise<Book[]> { /* portable SQL only */ }
  async save(book: Book): Promise<void> { /* upsert */ }
}

// apps/api/src/application/books/list-books.ts — USE CASE
export class ListBooks {
  constructor(private readonly books: BookRepository) {}
  async execute(userId: UserId): Promise<Book[]> {
    return this.books.listByUser(userId);
  }
}

// apps/api/src/presentation/http/books.routes.ts — TRANSLATION ONLY
fastify.get('/api/books', async (req, reply) => {
  const userId = authenticate(req);           // JWT → UserId, never from body
  reply.send(await listBooks.execute(userId));
});
```

Conventions: PascalCase classes/types, camelCase functions/variables, kebab-case
file names, named exports only (no default exports except route registration).
Domain errors are typed and framework-agnostic; HTTP status mapping happens in
the presentation layer only. Timestamps are ISO-8601 UTC strings; ids are UUIDs
(portable across SQLite and Postgres).

## Testing strategy

- **Vitest** in every workspace. Domain logic is developed test-first
  (red-green-refactor).
- **Unit tests:** domain entities, value objects, domain services, scaffold
  engine — no I/O, run in milliseconds.
- **Integration tests:** repositories against a temp SQLite file (fresh per
  suite); HTTP routes via `fastify.inject` (no network).
- **Contract test:** the scaffold engine is run against *every* method in the
  catalog — a new method must pass the same generic test without code changes.
- **Coverage bar:** domain layer 90%+ statements; no hard global gate for MVP
  (revisit at first deployment).
- Frontend: Vitest + @vue/test-utils for stores and components that carry
  logic; E2E (Playwright) deferred until the first vertical slice works.

## Boundaries

**Always:**

- Run `pnpm lint && pnpm test && pnpm typecheck` before committing.
- Validate every external input with zod at the presentation boundary.
- Scope every query by `userId`; derive the user from the verified JWT, never
  from request bodies or headers.
- Keep the dependency direction intact (`presentation → application → domain`).
- Use conventional commits (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`).

**Ask first:**

- Database schema changes (any migration).
- Adding a dependency to any workspace.
- Changing auth/token policy, JWT expiry, or hashing parameters.
- Adding a method to the catalog beyond the approved five.
- Adding export (EPUB/PDF), streaming, or anything on the out-of-scope list.

**Never:**

- Commit secrets, tokens, or real credentials (config comes from env).
- Implement shared/collaborative books, multi-tenant SaaS, billing, or mobile.
- Make AI autonomous (no background generation, no auto-accept of AI output).
- Bypass the domain layer from routes or stores (no business rules in
  presentation).
- Use SQLite-only SQL in portable repositories (Postgres-ready rule).

## Success criteria (project-wide)

1. Two seeded users can each create books without seeing the other's data
   (verified by an integration test that attempts cross-user access).
2. A user can create a book bound to each of the five catalog methods and
   complete every scaffold step, producing artifacts.
3. The binder supports nested folders, documents, reordering, and deletion with
   cascade rules, persisted across restarts.
4. AI assist works against LM Studio: a scaffold step suggestion and a
   selected-text action (continue/rewrite/critique) return model output that the
   user explicitly accepts.
5. Multiple books persist in progress; reopening the app restores state.

## Resolved decisions (2026-12-25, owner decisions)

1. **Account creation:** admin-created accounts; the admin generates a one-time
   invite token and sends the temporary registration link manually via email
   (out of band — no email infrastructure in the app). See `SPEC-identity.md`.
2. **JWT policy:** 24h access token, no refresh for MVP.
3. **MVP editor:** plain textarea + markdown.
4. **LLM streaming:** deferred; MVP is request/response.
5. **Backup:** the SQLite DB path comes from an env var (`DATABASE_PATH`);
   backups are manual (owner copies the file).
6. **Deployment:** bare `pnpm start` for now; Docker later.

## Open questions

None remaining — all resolved 2026-12-25. New ones get added here as they arise.
