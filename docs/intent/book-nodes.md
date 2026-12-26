# Statement of intent — book-nodes

**Date:** 2026-12-25
**Status:** Confirmed explicitly by the project owner (Sylvain Romiguier).
**Process:** interview-me skill — hypothesis → questions → restate → "Yes".

## Outcome

A Scrivener-like novel-writing application. Story-structure methods (Save the
Cat, Snowflake, + Hero's Journey, Story Circle, Seven-Point as first additions)
are **data-driven, guided scaffolds** that walk the user step by step and
generate the book's skeleton. The **binder** (folders, documents, notes,
character sheets) holds the manuscript. AI is an **assistive bolt-on** —
suggestions on scaffold prompts, generate/continue/rewrite/critique on selected
text — never autonomous.

## User

Sylvain and a small trusted group. Isolated accounts; each user works on their
own books. No shared editing, ever. Business/multi-tenant direction is possible
later but explicitly out of scope now.

## Why now

Greenfield personal project. The AI-agent rules file (`AGENTS.md`) is the first
artifact so every future agent session builds on the same understanding.

## Success

A user can: create a book, pick a method, be guided through its scaffold, write
the manuscript in the binder, persist multiple books in progress, and receive AI
assistance from a local LM Studio instance.

## Constraint

- Backend: Node + TypeScript + Fastify, **strict hexagonal architecture**,
  SOLID, OOP. Ports/adapters for persistence, LLM, auth.
- Frontend: Vue 3.
- LLM: OpenAI-compatible provider interface; LM Studio (local) is the first
  adapter.
- Self-hostable for a small group.

## Out of scope

- Real-time collaboration / shared books
- Public multi-tenant SaaS
- Billing
- Mobile apps
- Export (EPUB/PDF) — deferred to a later milestone unless the owner says
  otherwise

## Decisions resolved 2026-12-25 (spec phase)

1. Database: **SQLite now, Postgres-ready schema** (portable SQL only)
2. Auth: **JWT bearer tokens** (HS256, argon2id hashing)
3. Layout: **pnpm workspaces monorepo** (apps/api, apps/web, packages/shared)
4. Testing: **Vitest**, TDD for domain logic
5. UI language: **English only**

Capability map approved the same day (see `CAPABILITY-MAP.md`); module specs
`SPEC-<id>.md` are proposed, pending owner review.

## Still open

None — all resolved 2026-12-25 (see `SPEC.md` → Resolved decisions):
admin-created accounts + manual invite links, 24h JWT with no refresh, plain
textarea editor, no streaming for MVP, env-var DB path + manual backups,
bare `pnpm start` deployment.
