# Spec: web

**Status:** proposed — pending owner review. **Map id:** `web` (see `CAPABILITY-MAP.md`).
**Depends on:** all API modules (consumes `packages/shared` contracts).

## Objective

The Vue 3 frontend (English): a Scrivener-like writing environment — binder
tree, manuscript editor, method wizard, AI assist panel — for isolated users.

## Stack

Vue 3 (`<script setup>` + Composition API), TypeScript strict, Vite, Pinia,
vue-router. Vite dev proxy forwards `/api` to the Fastify server.

## Views / routes

| Route | View | Notes |
|---|---|---|
| `/login` | Login + register | token stored client-side (assumption below) |
| `/books` | Books list | create, open, delete |
| `/books/:id` | Book workspace | binder tree (left), editor (center), method wizard + AI panel (right) |

Auth guard on the router: no token → `/login`. Token in `localStorage`
(assumption — trusted self-hosted group; revisit if the threat model changes).

## Stores (Pinia)

`auth` (token, user), `books`, `binder` (tree state, reorder/move),
`scaffold` (current session, step answers), `ai` (pending suggestions — always
presented as candidates, never auto-applied).

## API client

Typed fetch wrapper in `apps/web/src/api/` using DTO types and zod schemas from
`packages/shared` — the same schemas the API validates with, so the frontend
gets validation errors for free and contracts cannot drift.

## UX rules

- AI output is always a **candidate**: shown in a panel/diff, inserted only on
  explicit user action. No auto-apply, no background generation.
- Scaffold wizard walks steps one at a time (the interview feel), showing the
  step's guidance/prompt; "suggest" button per step when `suggestWithAi`.
- Binder tree: drag to reorder/move, inline rename, delete with cascade confirm.
- Editor: plain textarea + markdown for MVP (open question 3 in `SPEC.md`).

## Acceptance criteria

1. Full happy path in a browser: register/login → create book → pick method →
   complete scaffold → write in binder → AI suggestion accepted into text.
2. Contract types shared with the API: a schema change in `packages/shared`
   breaks the build in both apps until reconciled.
3. No business rules in components: stores call the API client; views render.
4. Lint + typecheck clean; unit tests for stores with logic.

## Boundaries (module-specific)

- Always: English UI; candidates-not-autopilot for AI.
- Ask first: rich editor, streaming, new routes/views beyond MVP.
- Never: business rules in components; client-side-only validation as the sole
  guard (the API validates independently).
