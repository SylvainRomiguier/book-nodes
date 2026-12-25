# Capability Map: book-nodes

**Approved by the project owner: 2026-12-25.**

This map is the index of what exists. Every module spec (`SPEC-<id>.md`) traces
to a module id here. Module ids are **stable** — kebab-case, chosen once, never
renamed mid-initiative.

| Module id  | Responsibility                                                                                      | Depends on |
|------------|-----------------------------------------------------------------------------------------------------|------------|
| `identity` | Accounts, JWT bearer tokens, per-user data isolation                                                  | —          |
| `books`    | Book lifecycle: create, list, persist multiple books in progress (SQLite, Postgres-ready schema)      | `identity` |
| `methods`  | Method catalog (data-driven) + guided scaffold engine; scaffold steps may offer AI suggestions         | `identity`, `books`, `ai-assist` (port, type-only) |
| `binder`   | Scrivener-like binder: folders, documents, notes, character sheets; AI actions on selected text       | `identity`, `books`, `ai-assist` (port, type-only) |
| `ai-assist`| `LlmProvider` port + OpenAI-compatible adapter (LM Studio first); assistive actions only              | `identity` |
| `web`      | Vue 3 frontend (English) consuming the API                                                            | all of the above |

## Rules

1. **One-way dependencies, no cycles.** Arrows point one way only.
2. **Cross-module references are by id, never by import.** E.g. a binder item may
   carry a `sourceArtifactId` produced by a method scaffold; that is a loose id
   reference, not a type dependency. A module never imports another module's
   internals — only its published ports/contracts.
3. **The `ai-assist` port is consumed type-only** by `methods` and `binder`. The
   concrete adapter and wiring land with the `ai-assist` module in the build
   order; before that, `methods`/`binder` are developed against the port with a
   test double.
4. **Build order:** `identity` → `books` → `methods` → `binder` → `ai-assist` → `web`.
   Each module is specified, planned, tasked, and implemented before the next
   one that depends on it.

## Spec index

| Module id  | Spec              |
|------------|-------------------|
| `identity` | `SPEC-identity.md`   |
| `books`    | `SPEC-books.md`      |
| `methods`  | `SPEC-methods.md`    |
| `binder`   | `SPEC-binder.md`     |
| `ai-assist`| `SPEC-ai-assist.md` |
| `web`      | `SPEC-web.md`        |

Project-wide concerns (commands, structure, code style, testing, boundaries)
live in `SPEC.md`.
