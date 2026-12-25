# Spec: binder

**Status:** proposed — pending owner review. **Map id:** `binder` (see `CAPABILITY-MAP.md`).
**Depends on:** `identity`, `books`, `ai-assist` (port, type-only).

## Objective

The Scrivener-like manuscript space: a hierarchical binder of folders,
documents, notes, and character sheets, scoped per user per book.

## Domain model

- `BinderItem`: `id` (UUID), `bookId`, `userId`, `parentId?` (null = root),
  `kind` (`folder` | `document` | `character` | `note` | `research`), `title`,
  `content` (text/markdown), `order` (sibling position), `createdAt`,
  `updatedAt`, `sourceArtifactId?` (loose id reference to a method artifact —
  never an import; records "this beat became that scene").

## Ports (domain)

- `BinderRepository`: `listTree(bookId, userId)`, `findById(userId, id)`,
  `save(item)`, `delete(userId, id)`, `reorder(...)`. Scoped by userId.

## Domain rules

- Tree integrity: a folder cannot be its own ancestor; move operations reject
  cycles.
- Delete cascade: deleting a folder deletes its subtree (UI confirms; the API
  takes an explicit `cascade=true` flag — default `400` otherwise).
- Order is per-parent, dense integers; reorder renumbers siblings.

## Application / presentation

- Use cases: `CreateItem`, `RenameItem`, `MoveItem`, `ReorderItems`,
  `DeleteItem`, `GetTree`, `UpdateContent`.
- AI actions (via `LlmProvider` port, type-only): `GenerateText`,
  `ContinueText`, `RewriteText`, `CritiqueText` on user-selected text. Output is
  returned as a candidate the user explicitly inserts — never auto-written into
  the document.
- Routes: `GET /api/books/:bookId/binder` (tree),
  `POST /api/books/:bookId/binder`, `PATCH/DELETE /api/binder/items/:id`,
  `POST /api/binder/items/:id/ai` (`{ action, selection? }`).

## Acceptance criteria

1. Nested folders, documents, reordering, and deletion with cascade rules
   persist across restarts (integration tests).
2. Cycle prevention: moving a folder into its own descendant → `400`.
3. Cross-user access → `404`.
4. AI actions return model output only on explicit user request; nothing is
   written to a document without user confirmation (UI) — the API never
   mutates content from an AI response on its own.

## Boundaries (module-specific)

- Always: scope by userId; cascade deletes are explicit.
- Ask first: new item kinds, content format changes.
- Never: auto-apply AI output; client-supplied userId.
