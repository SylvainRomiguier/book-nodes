# book-nodes

A Scrivener-like novel-writing app for a small, trusted group of writers. Each
user works on isolated books; there is no shared editing, ever.

The core idea: **story-structure methods are guided scaffolds.** Pick a method
for a book (Save the Cat, Snowflake, Hero's Journey, Story Circle, Seven Point)
and the app walks you step by step through it until the book's skeleton exists.
The **binder** (folders, documents, notes) holds the manuscript you actually
write. AI is **assistive, never autonomous**: it suggests candidates, you decide.

## Requirements

- Node.js >= 22.12 (built and tested on Node 27)
- pnpm 11 (`corepack enable` or `npm i -g pnpm@11`)
- Optional: [LM Studio](https://lmstudio.ai) or any OpenAI-compatible server
  for AI assistance

## Setup

```bash
pnpm install
cp .env.example apps/api/.env   # then edit AI_MODEL etc. if needed
pnpm create-admin               # prompts for login + password (hidden input)
pnpm dev                       # api on :3000, web on :5173
```

Open http://localhost:5173, sign in, create a book, pick a method, and start
the scaffold wizard.

### Inviting writers

There is no public registration. An admin creates one-time invite tokens:

```bash
curl -s -X POST http://localhost:3000/api/admin/invites \
  -H "authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"login":"new-writer"}'
```

The response contains `rawToken` once (it is stored hashed). Share it out of
band; the invitee opens `/join?token=<rawToken>` in the web app and chooses a
password. Invites expire after 7 days.

### Production

```bash
pnpm build                 # shared -> api -> web
JWT_SECRET=*** openssl rand -hex 32 pnpm start        # api on :3000
pnpm start:web             # static web + /api proxy on :5173
```

`JWT_SECRET` is required when `NODE_ENV=production`.

## Environment

See [`.env.example`](.env.example) for every variable and its default:
`DATABASE_PATH`, `JWT_SECRET`, `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`,
`AI_TIMEOUT_MS`, `PORT`, `HOST`.

### AI with LM Studio

1. LM Studio → Server tab → start the local server (default `127.0.0.1:1234`).
2. Load a chat model and note its id (`GET /v1/models`).
3. Set `AI_BASE_URL=http://127.0.0.1:1234/v1` and `AI_MODEL=<id>`.

Any OpenAI-compatible endpoint works (Ollama's OpenAI shim, vLLM, …): swapping
providers is configuration, not code. The provider retries once on timeout,
network error and 5xx; provider failures surface as HTTP 502, never as a
silent fallback. API keys are never logged.

### Backups

The database is a single SQLite file (`DATABASE_PATH`). Back it up by copying
the file while the server is stopped (or with `sqlite3 .backup` while running).
Migrations are idempotent and re-run on every boot; the schema is portable
SQL so a later move to Postgres is a matter of swapping the persistence
adapter.

## Development

```bash
pnpm test        # vitest across all workspaces
pnpm lint        # eslint everywhere
pnpm typecheck   # tsc (api, shared) + vue-tsc (web)
```

Architecture: strict hexagonal (`presentation → application → domain`;
`infrastructure` implements domain ports), see `AGENTS.md` for the rules and
`SPEC-*.md` for the per-module specifications. Methods are **data**: JSON
fixtures in `apps/api/src/methods/catalog` interpreted by one method-agnostic
scaffold engine.
