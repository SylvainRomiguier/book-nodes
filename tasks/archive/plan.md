# Implementation Plan: book-nodes

**Status:** approved specs → this plan pending owner review.
**Specs:** `SPEC.md`, `SPEC-identity.md`, `SPEC-books.md`, `SPEC-methods.md`,
`SPEC-binder.md`, `SPEC-ai-assist.md`, `SPEC-web.md`.
**Map:** `CAPABILITY-MAP.md` (build order: identity → books → methods →
binder → ai-assist → web).

## Overview

A Scrivener-like novel-writing app for a small trusted group: admin-created
accounts via one-time invite links, JWT auth, per-user isolated books,
data-driven story-structure method scaffolds, a hierarchical binder, and
assistive-only AI via an OpenAI-compatible provider (LM Studio first).
pnpm workspaces monorepo: `apps/api` (Fastify, hexagonal), `apps/web`
(Vue 3), `packages/shared` (DTOs + zod).

## Architecture decisions

1. **Hexagonal layering, enforced by dependency direction:**
   `presentation → application → domain`; `infrastructure` implements domain
   ports. The domain layer imports nothing from frameworks or drivers.
2. **No ORM.** Hand-written, portable SQL inside repository adapters
   (SQLite now; the same SQL must run on Postgres with type-name changes).
   Migrations are numbered `.sql` files in `apps/api/migrations/`.
3. **UUIDs generated in the domain** (not by the database); timestamps are
   ISO-8601 UTC strings. Both portable across engines.
4. **Auth:** argon2id password hashing; JWT HS256 via `jose`; secret from
   env with fail-fast at boot when `NODE_ENV=production`; 24h expiry, no
   refresh for MVP. The UserId always comes from the verified token.
5. **Invite flow:** admin creates one-time invite tokens (hash stored only,
   7-day expiry); the link is sent manually via email, out of band. No public
   registration route exists.
6. **Methods are data.** Five catalog fixtures (JSON) interpreted by a single
   method-agnostic `ScaffoldEngine`. A contract test runs the engine against
   every catalog method; adding a fixture must pass it unchanged.
7. **`LlmProvider` port defined early** (task 3) so `methods`/`binder` can
   depend on it type-only with a fake provider in tests; the real
   OpenAI-compatible adapter lands with the `ai-assist` module (task 15).
8. **Shared contracts live in `packages/shared`** (DTO types + zod schemas),
   consumed by both apps so contracts cannot drift silently.
9. **AI is assistive:** every LLM call is user-initiated; output is a
   candidate the user explicitly accepts. No background generation exists.
10. **SQLite ops:** WAL mode + busy timeout; `DATABASE_PATH` env var; backups
    are manual (owner copies the file).

## Task list

Full task blocks (acceptance criteria, verification, files, sizes) live in
`tasks/todo.md`. Ordered index:

### Phase 0: Skeleton
- [ ] Task 1: Monorepo skeleton + API hello-world
- [ ] Task 2: Web skeleton + shared package + dev proxy

### Checkpoint A: Skeleton (after tasks 1-2)
- [ ] `pnpm install && pnpm build && pnpm lint && pnpm typecheck && pnpm test` all green
- [ ] `pnpm dev` serves API on :3000 and web on :5173 with `/api` proxied

### Phase 1: identity
- [ ] Task 3: `LlmProvider` port + fake provider (test double)
- [ ] Task 4: identity domain + use cases + unit tests
- [ ] Task 5: identity adapters (argon2, jose, SQLite, migration 001) + integration tests
- [ ] Task 6: identity HTTP surface + auth middleware + `create-admin` CLI

### Checkpoint B: identity (after task 6)
- [ ] Invite → accept → login → admin-only routes flow passes HTTP tests
- [ ] Cross-user isolation test present (A's token cannot touch B's data)
- [ ] No public registration route (404)

### Phase 2: books
- [ ] Task 7: books domain + use cases + unit tests
- [ ] Task 8: books SQLite repository + migration 002 + CRUD tests

### Checkpoint C: books (after task 8)
- [ ] Multiple books persist across restarts (temp DB file)
- [ ] Cross-user access returns 404

### Phase 3: methods
- [ ] Task 9: method catalog fixtures + types + loader
- [ ] Task 10: `ScaffoldEngine` + contract test over all five methods
- [ ] Task 11: scaffold HTTP surface + AI-suggestion endpoint (fake provider)

### Checkpoint D: methods (after task 11)
- [ ] A Save the Cat scaffold completes end-to-end over HTTP, producing 15 beats
- [ ] Contract test passes for all five catalog methods unchanged

### Phase 4: binder
- [ ] Task 12: binder domain (tree rules, cycles, cascade) + unit tests
- [ ] Task 13: binder repository + HTTP surface + tests
- [ ] Task 14: AI text-action endpoint (generate/continue/rewrite/critique)

### Checkpoint E: binder (after task 14)
- [ ] Nested folders, reorder, cascade delete persist; cycles rejected
- [ ] AI actions return candidates only on explicit request

### Phase 5: ai-assist (real adapter)
- [ ] Task 15: `OpenAiCompatibleProvider` + env config + contract tests vs two mocks

### Checkpoint F: ai-assist (after task 15)
- [ ] Request/response round-trip works against a mock OpenAI-compatible server
- [ ] Provider swap is config-only (verified by contract test)
- [ ] Manual check against local LM Studio documented in README

### Phase 6: web
- [ ] Task 16: auth flow UI (login, accept-invite, token store, router guard)
- [ ] Task 17: books list + create UI
- [ ] Task 18: binder tree UI (display, rename, reorder, move, delete)
- [ ] Task 19: method scaffold wizard UI
- [ ] Task 20: manuscript editor + AI actions panel

### Checkpoint G: web (after task 20)
- [ ] Full happy path in a browser: login → book → scaffold → write → AI suggestion accepted
- [ ] A schema change in `packages/shared` breaks both apps' builds until reconciled

### Phase 7: Ship
- [ ] Task 21: README quickstart + `.env.example` + `pnpm start` scripts

### Checkpoint H: Complete
- [ ] All module acceptance criteria met (`SPEC-*.md`)
- [ ] Project-wide success criteria 1-5 met (`SPEC.md`)
- [ ] Ready for owner review

## Risks and mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| SQLite write contention under concurrent users | Med | WAL mode + busy timeout; small trusted group; manual backups via `DATABASE_PATH`; portable SQL keeps the Postgres path open |
| Method catalog data drifts from what the engine expects | Med | Contract test runs the engine against every fixture; a new method must pass unchanged |
| JWT secret leaked or missing in prod | High | Env-only secret; fail-fast boot when `NODE_ENV=production`; never logged |
| Web editor scope creep (rich text) | Med | MVP is plain textarea + markdown; rich editor is an open future decision |
| Cross-user data leakage | High | Isolation integration test per module; repository contracts take `userId` |
| Workspace version drift / hoisting surprises | Low | Committed lockfile; pinned versions; `workspace:*` protocol |
| LM Studio unavailable during development | Low | Fake provider in all automated tests; manual check documented, never blocking |

## Parallelization opportunities

- **Sequential (must):** migrations, shared contract changes, anything touching
  `packages/shared` or the domain ports.
- **Safe to parallelize once Checkpoint B passes:** books vs methods vs binder
  domain work (separate modules, independent tests) — but the HTTP contracts
  should be agreed first (they are, in the specs).
- **Needs coordination:** web tasks 16-20 all consume the API contracts; build
  them after the corresponding module checkpoints, in order.

## Open questions

None — all resolved 2026-12-25 (see `SPEC.md` → Resolved decisions).
