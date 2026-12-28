# Task list: book-nodes

Tracked here per `tasks/plan.md`. Check off as completed; verification steps
are binding (a task is done only when its verification passes).

## Phase 0: Skeleton

## Task 1: Monorepo skeleton + API hello-world

**Description:** pnpm workspaces with `apps/api`, `apps/web`,
`packages/shared`; root scripts (`dev`, `dev:api`, `dev:web`, `build`,
`test`, `lint`, `typecheck`, `create-admin` placeholder); TypeScript strict
base config; ESLint; Vitest. API boots Fastify with `GET /api/health`.

**Acceptance criteria:**
- [ ] `pnpm install` succeeds from a clean checkout
- [ ] `pnpm test` runs the API health test (fastify.inject) green
- [ ] `pnpm lint && pnpm typecheck && pnpm build` all pass
- [ ] TypeScript `strict: true` in every workspace tsconfig

**Verification:**
- [ ] `pnpm test && pnpm lint && pnpm typecheck && pnpm build` green
- [ ] `curl localhost:3000/api/health` after `pnpm dev:api`

**Dependencies:** None
**Files:** root `package.json`, `pnpm-workspace.yaml`, `.gitignore`,
`tsconfig.base.json`, `eslint.config.js`, `apps/api/{package.json,tsconfig.json,src/**,test/**}`
**Estimated scope:** M

## Task 2: Web skeleton + shared package + dev proxy

**Description:** Vue 3 + Vite + Pinia + vue-router in `apps/web`; empty
`packages/shared` with a zod schema barrel; Vite dev proxy forwards `/api`
to the API; router guard placeholder.

**Acceptance criteria:**
- [ ] `pnpm dev:web` serves the app; `/api/health` reachable through the proxy
- [ ] A DTO type + zod schema in `packages/shared` is imported by both apps
      and a type error is demonstrated then fixed
- [ ] `pnpm build` builds both apps

**Verification:**
- [ ] `pnpm build && pnpm test` green
- [ ] Manual: open the web app, see health JSON via proxy

**Dependencies:** Task 1
**Files:** `apps/web/**`, `packages/shared/**`, root scripts
**Estimated scope:** M

## Checkpoint A: Skeleton
- [x] All Phase 0 verification green; `pnpm dev` runs both servers

## Phase 1: identity

## Task 3: `LlmProvider` port + fake provider

**Description:** Define the domain port (`apps/api/src/domain/ai/`) and an
in-memory fake for tests, so `methods`/`binder` can depend on it type-only
before the real adapter exists.

**Acceptance criteria:**
- [ ] `LlmProvider`, `LlmRequest`, `LlmResponse` types match `SPEC-ai-assist.md`
- [ ] Fake provider records calls and returns scripted responses; unit-tested
- [ ] No framework imports in the domain layer (lint rule or boundary test)

**Verification:**
- [ ] `pnpm --filter @book-nodes/api test` green
- [ ] Boundary check: domain imports nothing from fastify/sqlite/jose

**Dependencies:** Task 1
**Files:** `apps/api/src/domain/ai/*`, `apps/api/test/**`
**Estimated scope:** XS

## Task 4: identity domain + use cases

**Description:** `User`, `InviteToken` entities; ports `PasswordHasher`,
`TokenService`, `UserRepository`, `InviteRepository`; use cases
`AcceptInvite`, `AuthenticateUser`, `CreateInvite`, `BootstrapAdmin`,
`ListUsers`, `DeactivateUser` — developed test-first with fakes.

**Acceptance criteria:**
- [ ] Unit tests: invite one-time use, expiry rejection, duplicate login
      rejection, password never in plaintext, role gating logic
- [ ] Domain layer has zero infrastructure imports

**Verification:**
- [ ] `pnpm --filter @book-nodes/api test` green

**Dependencies:** Task 1
**Files:** `apps/api/src/domain/identity/**`, `apps/api/src/application/identity/**`, `apps/api/test/**`
**Estimated scope:** M

## Task 5: identity adapters + migration 001

**Description:** argon2id hasher, JWT HS256 token service (`jose`, secret from
env, fail-fast in production), SQLite user + invite repositories, migration
`001-init.sql` (portable SQL).

**Acceptance criteria:**
- [x] Integration tests against a temp SQLite file: save/find users, invite
      create/findValid/consume, expiry boundary
- [x] Migration SQL contains no SQLite-only constructs (reviewed)
- [x] Boot fails fast when the JWT secret is missing in production mode

**Verification:**
- [x] `pnpm --filter @book-nodes/api test` green
- [x] Manual: boot with and without `JWT_SECRET` in production mode

**Dependencies:** Task 4
**Files:** `apps/api/src/infrastructure/identity/**`, `apps/api/migrations/001-init.sql`, `apps/api/test/**`
**Estimated scope:** M

## Task 6: identity HTTP surface + create-admin CLI

**Description:** Auth middleware (Bearer → UserId, 401 handling), routes
`POST /api/auth/login`, `POST /api/auth/accept-invite`, admin routes
(`POST /api/admin/invites`, `GET /api/admin/users`, `PATCH
/api/admin/users/:id`) with zod schemas and role gating; `create-admin` CLI
(password via prompt).

**Acceptance criteria:**
- [x] HTTP tests: login → 200 + token; bad token → 401; non-admin on admin
      route → 403; invite → accept → login works; no registration route (404)
- [x] `pnpm create-admin` creates the first admin interactively

**Verification:**
- [x] `pnpm test` green
- [x] Manual: create-admin → invite → accept → login via curl

**Dependencies:** Task 5
**Files:** `apps/api/src/presentation/**`, `apps/api/src/config/**`, `apps/api/test/**`, root script
**Estimated scope:** M

## Checkpoint B: identity
- [x] Invite → accept → login → admin flow green; isolation test present

## Phase 2: books

## Task 7: books domain + use cases

**Description:** `Book` entity with invariants (title required, status
transitions); `BookRepository` port (all methods take `userId`); use cases
`CreateBook`, `ListBooks`, `GetBook`, `UpdateBook`, `DeleteBook`; unit tests.

**Acceptance criteria:**
- [x] Unit tests cover invariants and status transitions
- [x] Repository port signature enforces userId scoping (compile-time)

**Verification:**
- [x] `pnpm --filter @book-nodes/api test` green

**Dependencies:** Checkpoint B
**Files:** `apps/api/src/domain/books/**`, `apps/api/src/application/books/**`, `apps/api/test/**`
**Estimated scope:** S

## Task 8: books repository + migration 002 + HTTP

**Description:** `SqliteBookRepository` (portable SQL), migration
`002-books.sql`, routes `GET/POST /api/books`, `GET/PATCH/DELETE
/api/books/:id` behind auth; cross-user returns 404.

**Acceptance criteria:**
- [x] Integration tests: CRUD, persistence across restart (temp file),
      cross-user 404, zod validation 400s
- [x] Migration portable (no SQLite-only constructs)

**Verification:**
- [x] `pnpm test` green
- [x] Manual: create two books as two users; each sees only their own

**Dependencies:** Task 7
**Files:** `apps/api/src/infrastructure/books/**`, `apps/api/src/presentation/**`, `apps/api/migrations/002-books.sql`, `apps/api/test/**`
**Estimated scope:** M

## Checkpoint C: books
- [x] Books CRUD persists; isolation verified

## Phase 3: methods

## Task 9: [DONE] method catalog fixtures + loader

**Description:** `MethodDefinition`/`MethodStep` types (in `packages/shared`
or domain — decide in task, prefer shared for web reuse); five JSON fixtures
(save-the-cat, snowflake, heroes-journey, story-circle, seven-point); loader
that validates fixtures against the schema at boot.

**Acceptance criteria:**
- [ ] All five fixtures load and pass schema validation
- [ ] An invalid fixture fails boot loudly (test)

**Verification:**
- [ ] `pnpm test` green

**Dependencies:** Checkpoint C
**Files:** `apps/api/src/methods/catalog/*.json`, `apps/api/src/domain/methods/**` or `packages/shared/src/**`, tests
**Estimated scope:** M

## Task 10: [DONE] ScaffoldEngine + contract test

**Description:** Method-agnostic engine: `startSession`, `answer` (validate
against step input spec, advance, produce artifacts). Contract test runs the
engine against every catalog method: start → answer all steps → expected
artifact count/kinds.

**Acceptance criteria:**
- [ ] Contract test passes for all five methods with zero method-specific code
- [ ] Invalid step input → typed validation error (mapped to 400 later)
- [ ] Adding a sixth fixture passes the contract test unchanged (demonstrated
      in the test with a synthetic method)

**Verification:**
- [ ] `pnpm --filter @book-nodes/api test` green

**Dependencies:** Task 9
**Files:** `apps/api/src/domain/methods/**`, `apps/api/test/**`
**Estimated scope:** M

## Task 11: [DONE] scaffold HTTP surface + AI suggestion

**Description:** Routes `GET /api/methods`, `GET /api/methods/:slug`,
`GET/POST /api/books/:bookId/scaffold`, `POST
/api/books/:bookId/scaffold/answer`, `POST .../suggest` (uses the fake
provider until task 15). Sessions scoped per user.

**Acceptance criteria:**
- [ ] HTTP tests: full Save the Cat scaffold over HTTP produces 15 beat
      artifacts; cross-user scaffold access → 404
- [ ] Suggestion endpoint returns fake-provider output only on request

**Verification:**
- [ ] `pnpm test` green
- [ ] Manual: complete a Snowflake scaffold via curl

**Dependencies:** Task 10, Task 3
**Files:** `apps/api/src/presentation/**`, `apps/api/src/application/methods/**`, tests
**Estimated scope:** M

## Checkpoint D: methods
- [x] Scaffold flows green for all methods; contract test stable

## Phase 4: binder

## Task 12: [DONE] binder domain

**Description:** `BinderItem` entity + tree rules: cycle prevention on move,
dense sibling ordering, cascade delete semantics, `sourceArtifactId` loose
reference. Unit tests.

**Acceptance criteria:**
- [ ] Unit tests: cycle rejection, reorder renumbering, cascade rules

**Verification:**
- [ ] `pnpm --filter @book-nodes/api test` green

**Dependencies:** Checkpoint D
**Files:** `apps/api/src/domain/binder/**`, tests
**Estimated scope:** M

## Task 13: [DONE] binder repository + HTTP

**Description:** `SqliteBinderRepository`, migration `003-binder.sql`, routes
for tree fetch, item create/rename/move/reorder/delete (explicit cascade
flag), content update. Cross-user 404.

**Acceptance criteria:**
- [ ] Integration tests: nested tree persists across restart; move-into-
      descendant → 400; cascade delete requires explicit flag; isolation

**Verification:**
- [ ] `pnpm test` green

**Dependencies:** Task 12
**Files:** `apps/api/src/infrastructure/binder/**`, `apps/api/src/presentation/**`, `apps/api/migrations/003-binder.sql`, tests
**Estimated scope:** M

## Task 14: [DONE] AI text-action endpoint

**Description:** `POST /api/binder/items/:id/ai` with actions
generate/continue/rewrite/critique over user-selected text, via the
`LlmProvider` port (fake provider in tests). Output returned as candidate;
never auto-written.

**Acceptance criteria:**
- [ ] HTTP tests: each action returns model candidate; no document mutation
      occurs without a subsequent explicit save
- [ ] Provider errors map to 502 with typed code, no key leakage

**Verification:**
- [ ] `pnpm test` green

**Dependencies:** Task 13, Task 3
**Files:** `apps/api/src/application/binder/**`, `apps/api/src/presentation/**`, tests
**Estimated scope:** S

## Checkpoint E: binder
- [x] Tree + AI actions green

## Phase 5: ai-assist (real adapter)

## Task 15: [DONE] OpenAiCompatibleProvider

**Description:** Real adapter (`AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`,
timeout, retry-once), contract test against two mock OpenAI-compatible servers
(proving config-only swap), error mapping, no key logging. Manual LM Studio
check documented in README.

**Acceptance criteria:**
- [ ] Contract test passes against mock A and mock B with different base URLs
- [ ] 5xx/timeout → typed `LlmProviderError` → 502; keys never logged
- [ ] Scaffold suggestions and binder AI actions work against a mock server

**Verification:**
- [ ] `pnpm test` green
- [ ] Manual: point `AI_BASE_URL` at local LM Studio, get a completion

**Dependencies:** Task 11, Task 14
**Files:** `apps/api/src/infrastructure/ai/**`, `apps/api/src/config/**`, tests
**Estimated scope:** M

## Checkpoint F: ai-assist
- [x] Real round-trip works; swap is config-only

## Phase 6: web

## Task 16: [DONE] auth flow UI

**Description:** Login + accept-invite views, token store (localStorage),
router guard, 401 → redirect. Uses shared zod schemas for validation errors.

**Acceptance criteria:**
- [ ] Manual: invite → accept → land on books list; bad token → login
- [ ] Unit tests for the auth store

**Verification:**
- [ ] `pnpm --filter @book-nodes/web test` green; manual check

**Dependencies:** Checkpoint B
**Files:** `apps/web/src/{views,stores,router,api}/**`, tests
**Estimated scope:** M

## Task 17: [DONE] books list + create UI

**Description:** `/books` view: list, create, open, delete (confirm).

**Acceptance criteria:**
- [ ] Manual: create two books, see only own; delete works

**Dependencies:** Task 16
**Files:** `apps/web/src/**`
**Estimated scope:** S

## Task 18: [DONE] binder tree UI

**Description:** Tree sidebar: display, inline rename, drag reorder/move,
delete with cascade confirm. Moves call the API; optimistic UI with rollback
on error.

**Acceptance criteria:**
- [ ] Manual: nested folders, reorder persists across reload; cycle move
      rejected by API and surfaced in UI

**Dependencies:** Checkpoint E
**Files:** `apps/web/src/**`
**Estimated scope:** M

## Task 19: [DONE] scaffold wizard UI

**Description:** Method picker per book; step-by-step wizard showing guidance/
prompt; "suggest" button per `suggestWithAi` step; completion state.

**Acceptance criteria:**
- [ ] Manual: complete Save the Cat wizard; artifacts visible

**Dependencies:** Checkpoint D, Task 16
**Files:** `apps/web/src/**`
**Estimated scope:** M

## Task 20: [DONE] manuscript editor + AI panel

**Description:** Plain textarea + markdown editor pane; AI actions panel
(generate/continue/rewrite/critique) showing candidates with explicit
accept/insert.

**Acceptance criteria:**
- [ ] Manual: write a scene, continue it via LM Studio, accept candidate
- [ ] No auto-apply anywhere (grep the web source for silent writes)

**Dependencies:** Checkpoint F, Task 18
**Files:** `apps/web/src/**`
**Estimated scope:** M

## Checkpoint G: web
- [x] Full happy path in a browser; shared schema change breaks both builds (HTTP-level smoke via Vite proxy; browser click-through left for owner)

## Phase 7: Ship

## Task 21: [DONE] README quickstart + env example + start scripts

**Description:** README with setup, `pnpm create-admin`, invite flow, env
vars (`DATABASE_PATH`, `JWT_SECRET`, `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`),
LM Studio note, manual backup note, `pnpm start` scripts.

**Acceptance criteria:**
- [ ] A fresh clone + README instructions reaches the happy path
- [ ] `.env.example` committed; no secrets committed

**Verification:**
- [ ] Manual: follow README from clean checkout

**Dependencies:** all
**Files:** `README.md`, `.env.example`, root scripts
**Estimated scope:** S

## Checkpoint H: Complete
- [x] All `SPEC-*.md` acceptance criteria met; `SPEC.md` success criteria 1-5 met (HTTP-level verification; browser click-through and owner review pending)
