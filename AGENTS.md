# AGENTS.md — book-nodes

> **This file is the contract for AI agents working on this repository.**
> Read it fully before making any change. If a task conflicts with a rule below,
> stop and ask the human — do not silently expand scope or weaken a rule.

## What this project is

**book-nodes** is a Scrivener-like novel-writing application for a small, trusted
group of users. Each user has an isolated account and works on their own books;
there is no shared editing, ever.

The app's core idea: **story-structure methods are guided scaffolds.** The user
picks a method for a book (Save the Cat, Snowflake, …) and is walked step by
step through it — like an interview — until the book's skeleton exists. The
scaffold generates structure; the **binder** (folders, documents, notes,
character sheets) holds the manuscript the user actually writes.

AI is **assistive, never autonomous**. It suggests; the writer decides.

## Confirmed intent (2026-12-25, confirmed by the project owner)

- **Outcome:** guided method scaffolds + Scrivener-like binder + assistive AI.
- **Users:** small trusted group, isolated accounts, own books. No collaboration.
- **Why now:** greenfield personal project; this rules file exists so every
  future agent session builds on the same understanding.
- **Success:** a user can create a book, pick a method, be guided through its
  scaffold, write in the binder, persist multiple books in progress, and get AI
  assistance from a local LM Studio instance.
- **Constraint:** Node + TypeScript + Fastify backend, strict hexagonal
  architecture, SOLID, OOP; Vue 3 frontend; OpenAI-compatible LLM interface with
  LM Studio as the first adapter; self-hostable for a small group.
- **Out of scope:** real-time collaboration / shared books, public multi-tenant
  SaaS, billing, mobile apps. Export (EPUB/PDF) is deferred to a later
  milestone unless the owner says otherwise.

## Hard rules

### 1. Architecture: hexagonal, non-negotiable

- The **domain layer** (entities, value objects, domain services, port interfaces)
  has **zero** dependencies on frameworks, drivers, HTTP, or the database. It is
  pure TypeScript.
- Dependency direction: `presentation → application → domain`;
  `infrastructure` implements domain ports and may depend on the domain, never
  the reverse.
- Every external capability is a **port** (interface in the domain/application)
  with one or more **adapters** (in infrastructure): persistence, LLM provider,
  auth, clock, id generation, file storage.
- Fastify routes, Vue components, and SQL never contain business rules. They
  translate; the domain decides.

### 2. SOLID + OOP

- Single responsibility per class/module; one reason to change per module.
- Depend on port abstractions, not concrete adapters. Inject, don't instantiate.
- Open/closed: adding a method or an LLM provider must not require editing
  existing domain code — only adding new data or a new adapter.
- Prefer composition and small interfaces over inheritance trees.

### 3. Methods are data, not code

A story-structure **method** is a data record (id, name, description, ordered
steps, prompts per step, output shape — e.g. beats, chapters). Adding a new
method must be possible without changing domain logic. The first catalog:

| Method | Shape |
|---|---|
| Save the Cat! (Blake Snyder) | 15 beats |
| The Snowflake Method (Randy Ingermanson) | progressive expansion: logline → paragraph → page → scene list |
| The Hero's Journey (Campbell / Vogler) | 12 stages |
| Story Circle (Dan Harmon) | 8 steps |
| Seven-Point Story Structure (Dwight Swain) | 7 plot points |

Methods are guided step by step, conversationally — the same feel as an
interview. A scaffold step may optionally offer AI-assisted suggestions (rule 4).

### 4. AI is assistive, never autonomous

- All LLM access goes through the `LlmProvider` port. No provider SDK appears
  in the domain or application layers.
- The first adapter targets an **OpenAI-compatible API** (LM Studio locally);
  the interface must allow swapping provider/model later without domain changes.
- AI surfaces are: (a) suggestions while answering scaffold-step prompts,
  (b) generate / continue / rewrite / critique on selected binder text.
- There is no "generate the whole book" flow. The writer stays in control.

### 5. Scope guard

Do **not** implement, scaffold toward, or "prepare for": shared/collaborative
books, multi-tenant public SaaS, billing, mobile clients. If a task seems to
require one of these, stop and ask the owner. Export (EPUB/PDF) is deferred by
default — ask before adding it.

## Stack (confirmed 2026-12-25)

- **Backend:** Node.js 22+ + TypeScript (strict) + Fastify 5.
- **Frontend:** Vue 3 (`<script setup>` + Composition API), Vite, Pinia,
  vue-router. English-only UI.
- **Database:** SQLite now (`node:sqlite` built-in module; zero native deps on
  Node 27 alpha), Postgres-ready schema — portable SQL only, no
  SQLite-only constructs.
- **Auth:** JWT bearer tokens (HS256, `jose`), argon2id password hashing.
- **Monorepo:** pnpm workspaces — `apps/api`, `apps/web`, `packages/shared`
  (shared DTO types + zod schemas).
- **Tests:** Vitest; TDD for domain logic. Lint: ESLint.

## Resolved decisions (2026-12-25)

Database, auth, repo layout, UI language, and the capability map are settled —
see `CAPABILITY-MAP.md` (approved) and `SPEC.md` / `SPEC-<id>.md` (proposed).
Remaining open questions (registration model, token expiry, MVP editor
richness, streaming, deployment) live in `SPEC.md` → Open questions.

## Resolved decisions (2026-12-25, owner decisions)

1. Account creation: **admin-created accounts** with a one-time invite link
   sent manually via email; no open registration. First admin via the
   `pnpm create-admin` CLI.
2. JWT policy: 24h access token, no refresh for MVP.
3. MVP editor: plain textarea + markdown.
4. LLM streaming: deferred (request/response for MVP).
5. Backup: SQLite path from env (`DATABASE_PATH`); manual backups by the owner.
6. Deployment: bare `pnpm start` for now; Docker later.

No open decisions remain. New ones go in `SPEC.md` → Open questions.

## Conventions

- TypeScript `strict: true` everywhere; no `any` without an inline justification.
- Domain entities and value objects are classes or frozen objects with explicit
  invariants; no anemic "data bag" domains — behavior lives with the data.
- Errors: domain errors are typed and framework-agnostic; translation to HTTP
  happens at the presentation layer only.
- Every feature that touches the domain ships with tests for the domain rules.
- Commit messages: conventional commits (`feat:`, `fix:`, `refactor:`, …).

## For agents: workflow

1. Read this file and `docs/intent/book-nodes.md` before any change.
2. Prefer small, reviewable changes; keep the dependency direction intact.
3. When a rule here is ambiguous for your task, ask — do not rationalize.
4. Update this file only when the owner confirms a change of intent or a new
   open decision is settled.

### Visual UI verification (headless Chrome)

Any change that touches `apps/web` must be verified as rendered, not just
compiled. The workflow (owner-confirmed, 2026-12-26):

1. Start the stack: `pnpm dev` (API on :3000; web on :5173 or the next free
   port — read the Vite banner).
2. Launch headless Chrome with remote debugging:
   `google-chrome --headless=new --no-sandbox --remote-debugging-port=9222 --user-data-dir=/tmp/bn-chrome-profile --window-size=1280,900 about:blank &`
3. Seed a throwaway admin + demo book in the local dev DB (idempotent):
   `node scripts/visual-check.mjs --seed`
4. Capture every view and Read the PNGs: `node scripts/visual-check.mjs /tmp/shots-<label>`

Gotchas learned the hard way:

- The dev JWT secret is random per API boot and `tsx watch` restarts on some
  edits, invalidating old tokens. Re-run `--seed` after an API restart (it
  re-logins and refreshes `/tmp/bn-token`). A dev-only `JWT_SECRET` is pinned
  in the gitignored `apps/api/.env` to avoid the churn.
- The `pi-to-chrome` extension's `/chrome-start` is an interactive TUI slash
  command; agents cannot run it. Drive port 9222 directly as above; the human
  runs `/chrome-start` when they want the `chrome_inspect` tool themselves.
- `pkill -f "tsx watch"` kills your own shell when the pattern appears in your
  command line; use `pkill -f "tsx[ ]watch"`. Note the tsx watcher's process
  cmdline is `.../tsx/dist/cli.mjs watch ...`; kill leftovers with
  `pkill -f "cli[.]mjs watch"` — several orphaned watchers can fight over port
  3000 and make every token look stale (401s that never heal).
- pi-lens reports transient TS syntax 🔴 on freshly edited `.vue` files (the LSP
  parses them as TypeScript until it catches up). Trust `pnpm typecheck` and
  `pnpm lint` (0 errors required; Vue template warnings are the tolerated bar).
- The UI design source of truth is the calm design system: tokens and base
  styles live in `apps/web/src/styles/calm.css`; view styles consume the
  `--bn-*` tokens only.
