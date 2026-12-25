# Spec: methods

**Status:** proposed — pending owner review. **Map id:** `methods` (see `CAPABILITY-MAP.md`).
**Depends on:** `identity`, `books`, `ai-assist` (port, type-only).

## Objective

The story-structure method catalog and the guided scaffold engine: the app's
core idea. Methods are **data, not code** — adding a method must never require
editing domain logic (open/closed principle, enforced by a contract test).

## Domain model

- `MethodDefinition` (data): `id`, `slug`, `name`, `description`,
  `steps: MethodStep[]`.
- `MethodStep` (data): `key`, `title`, `guidance`, `prompt?`,
  `input: { type: 'text' | 'longform' | 'list' | 'select', options?, required }`,
  `produces?: ArtifactKind`, `suggestWithAi?: boolean`.
- `ScaffoldSession`: `id`, `bookId`, `userId`, `methodId`, `currentStepKey`,
  `answers: StepAnswer[]`, `status` (`in-progress` | `completed`).
- `Artifact`: `id`, `bookId`, `userId`, `methodStepKey`, `kind`,
  `payload` (JSON), `linkedBinderItemId?` (loose id reference, never an import).

## Catalog (shipped as data)

| slug | shape |
|---|---|
| `save-the-cat` | 15 beats (Blake Snyder) |
| `snowflake` | progressive expansion: logline → paragraph → page → scene list (Ingermanson) |
| `heroes-journey` | 12 stages (Campbell / Vogler) |
| `story-circle` | 8 steps (Dan Harmon) |
| `seven-point` | 7 plot points (Dwight Swain) |

Stored as JSON fixtures under `apps/api/src/methods/catalog/`, seeded at startup
or on first access. Adding a method = adding a fixture (+ optional AI prompt
hints). No domain code changes.

## Domain services

- `ScaffoldEngine` (method-agnostic): `startSession(book, method)`,
  `answer(session, stepKey, value)` → validates against the step's input spec,
  advances, produces artifacts where `produces` is set. The engine interprets
  step data; it knows nothing about any specific method.

## Ports used

- `LlmProvider` (from `ai-assist`, type-only): steps with `suggestWithAi: true`
  may offer a model suggestion for the step prompt. Suggestions are shown to
  the user, never auto-accepted.

## Application / presentation

- Use cases: `ListMethods`, `StartScaffold`, `AnswerStep`, `GetScaffoldState`,
  `SuggestForStep` (AI).
- Routes: `GET /api/methods`, `GET /api/methods/:slug`,
  `GET/POST /api/books/:bookId/scaffold`, `POST /api/books/:bookId/scaffold/answer`.

## Acceptance criteria

1. **Contract test:** the scaffold engine runs against *every* catalog method —
   start, answer all steps, produce expected artifacts — with zero method-specific
   code. Adding a sixth fixture passes the same test unchanged.
2. Step answers are validated against the step input spec; invalid input → `400`
   with a field-level error.
3. A completed scaffold produces artifacts linked to the book; artifacts are
   visible to the owning user only.
4. AI suggestions (when enabled on a step) are returned as candidate text the
   user explicitly accepts or discards.

## Boundaries (module-specific)

- Always: methods ship as data fixtures; the engine stays method-agnostic.
- Ask first: adding a method beyond the approved five; changing the step schema.
- Never: hardcode a method's steps in domain code; auto-accept AI output.
