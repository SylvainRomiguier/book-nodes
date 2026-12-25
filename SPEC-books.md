# Spec: books

**Status:** proposed — pending owner review. **Map id:** `books` (see `CAPABILITY-MAP.md`).
**Depends on:** `identity`.

## Objective

Persist multiple books in progress per user, with a minimal, portable schema
(SQLite now, Postgres-ready).

## Domain model

- `Book`: `id` (UUID), `userId`, `title`, `synopsis?`, `methodId?` (nullable —
  a book may not use a scaffold method), `status` (`draft` | `in-progress` |
  `completed`), `createdAt`, `updatedAt` (ISO-8601 UTC strings).

## Ports (domain)

- `BookRepository`: `listByUser(userId)`, `findById(userId, id)`,
  `save(book)`, `delete(userId, id)`. All methods take `userId` — isolation is
  a repository contract, not a middleware hope.

## Adapters (infrastructure)

- `SqliteBookRepository` via `better-sqlite3`. Portable SQL only: TEXT for ids
  and timestamps, no SQLite-only functions, no `AUTOINCREMENT` reliance for ids
  (UUIDs generated in the domain). Migrations:
  `apps/api/migrations/001-init.sql` (users + books), numbered thereafter.

## Application / presentation

- Use cases: `CreateBook`, `ListBooks`, `GetBook`, `UpdateBook`, `DeleteBook`.
- Routes (all behind auth middleware): `GET/POST /api/books`,
  `GET/PATCH/DELETE /api/books/:id`. Zod schemas at the boundary.

## Acceptance criteria

1. A user can create, list, update, and delete multiple books; state survives
   restarts (integration test with a temp DB file).
2. Cross-user access returns `404` (not `403` — do not leak existence).
3. Schema is portable: the same SQL runs on SQLite and Postgres with only
   type-name changes (reviewed at each migration).
4. Domain invariants (title required, status transitions) are unit-tested.

## Boundaries (module-specific)

- Always: scope every query by userId; UUID ids; ISO-8601 UTC timestamps.
- Ask first: schema changes (any migration), new book fields.
- Never: SQLite-only SQL in portable repositories; client-supplied userId.
