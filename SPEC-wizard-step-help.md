# Spec: Wizard step help — AI suggestion on every step + short example per step

**Status:** proposed — pending owner review.
**Map ids:** `methods`, `ai-assist`, `web` (see `CAPABILITY-MAP.md`). No new module;
the capability map is unchanged. Project-wide commands, structure, style, and
boundaries live in `SPEC.md`; this spec adds only what this feature changes.
**Decisions recorded (owner, 2026-12-27):** one feature spec; remove the
`suggestWithAi` gate and derive prompts (including prior answers); static,
required, labelled-block examples; insert suggestion at cursor / append
instead of overwriting.

## Objective

Today, only 7 of the 46 catalog steps (across the five methods) offer an AI
suggestion — the rest have no `suggestWithAi` flag, no `prompt`, and
`SuggestForStep` rejects them with `400`. And no step shows an example of the
kind of content expected, so a first-time writer must guess from the guidance
alone.

This feature makes every wizard step self-explanatory and AI-assisted:

1. **AI suggestion on every step of every method.** The `Suggest with AI`
   button appears on all steps. Steps with an explicit `prompt` keep it; the
   other steps get a prompt derived from the step's title and guidance, with
   the user's prior answers to earlier steps in the same method as context.
2. **A short, static example on every step.** Each catalog step carries an
   `example` — one or two sentences illustrating the *shape* of a good answer
   — rendered in a labelled block above the input.

Both aids are **assistive only** (AGENTS rule 4): the example is display-only
and never pre-fills or counts as an answer; a suggestion is a candidate that
is inserted into the input only when the user explicitly asks, and only after
review, before saving.

Success looks like: a user starting any of the five methods sees, on every
step, a guidance line, an example, and a working `Suggest with AI` button —
with no step requiring a special flag or hand-written prompt to qualify.

## Tech Stack

Unchanged from `SPEC.md`: Node 22+ / TypeScript strict, Fastify 5,
`node:sqlite`, Vue 3 + Pinia, `packages/shared` zod DTOs, Vitest.
All LLM access stays behind the existing `LlmProvider` port
(`apps/api/src/domain/ai/llm-provider.ts`); the OpenAI-compatible adapter and
its env config (`AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`) are untouched.

## Commands

All commands run from the repo root (from `SPEC.md`):

```bash
pnpm install          # install workspace dependencies
pnpm dev              # run api + web dev servers in parallel
pnpm build            # build all workspaces
pnpm test             # run all Vitest suites
pnpm lint             # ESLint across workspaces
pnpm typecheck        # tsc --noEmit in all workspaces
pnpm create-admin      # bootstrap the first admin account (CLI, password prompt)
```

Verification for this feature additionally requires the headless-Chrome
visual check from `AGENTS.md` (seed, then capture the wizard on at least one
step with an explicit prompt and one step using a derived prompt).

## Project Structure

No new directories. Files this feature touches:

```text
packages/shared/src/index.ts                 → methodStepSchema: add required
                                               `example`, remove `suggestWithAi`
apps/api/src/domain/methods/types.ts         → MethodStep: add required
                                               `example`, remove `suggestWithAi`
apps/api/src/application/methods/use-cases.ts→ SuggestForStep: drop the gate,
                                               derive prompt, include prior
                                               answers; extract pure prompt
                                               builder (testable without I/O)
apps/api/src/methods/catalog/*.json (×5)     → `example` on all 46 steps;
                                               remove every `suggestWithAi`
apps/web/src/views/ScaffoldView.vue          → example block, Suggest button
                                               on every step, insert-at-cursor,
                                               list input (prerequisite, see below)
apps/web/src/stores/scaffold.ts              → clear lastSuggestion on answer
                                               and on step change
apps/api/test/methods.catalog.test.ts        → example contract test
apps/api/test/methods.http.test.ts           → suggest succeeds on a
                                               previously gated step
apps/api/test/methods.engine.test.ts         → test literals gain `example`
apps/api/test/ai.provider.test.ts            → stop selecting steps by the
                                               removed `suggestWithAi` flag
apps/web/test/                               → store/component tests (see Testing)
```

Dependency direction is unchanged: `presentation → application → domain`;
`infrastructure` implements ports; the web app depends only on
`packages/shared` contracts. Methods remain data, not code — the engine and
all domain rules stay method-agnostic.

## Design

### 1. Step data: `example` in, `suggestWithAi` out

- `MethodStep` (domain) and `methodStepSchema` (shared) gain
  `example: string` — **required**, `min(1)`, non-blank. The loader already
  validates every fixture against `methodDefinitionSchema`, so a missing or
  blank example fails loudly at boot, exactly like a missing title.
- `example` is a short generic illustration of the expected answer shape,
  **not** the user's story content and not tied to a premise shared across a
  method's steps. Length bar (enforced by the catalog contract test):
  **at most 280 characters**. For `list` steps (only `snowflake/scene-list`
  today), `example` is a *single* example line, not a list.
- `suggestWithAi` is **removed** from the domain type, the shared schema,
  and all five fixtures. It is a dead gate once every step is suggestable;
  leaving it set `true` everywhere would only preserve a second source of
  truth. No persisted data is affected — steps live only in the JSON fixtures.
- `prompt` stays optional. The seven steps that already have one keep it
  verbatim; the other 39 get a derived prompt at request time (below).

### 2. Suggestion prompt construction

`SuggestForStep` drops the `DomainInvariantError` gate. It still 404s when
the session, method, or step does not exist (unknown `stepKey` included),
and still scopes the session by `userId` + `bookId`. The request to
`LlmProvider.complete` is built by a pure, exported function
`buildStepSuggestionPrompt(...)` in the application layer, so prompt rules
are unit-testable without an LLM:

- **System message** unchanged: fiction-structure assistant, one candidate,
  never final prose.
- **User message** = the step's explicit `prompt` if present; otherwise a
  derived instruction containing, in order: method name, step title, step
  guidance, and the input kind (`text` / `longform` / `list`). For `list`
  steps the derived prompt additionally instructs one item per line.
- **Prior-answer context:** answers already given in the current session for
  steps that *precede* the requested step in method order are appended as
  `Step title: value` lines (list values joined with `; `). Answers for the
  current step or later steps, and answers from other books, are never
  included. This is what makes e.g. a `final-image` suggestion aware of the
  opening image.
- Response handling is unchanged: `{ suggestion: string }` via
  `suggestionResponseSchema`; `LlmProviderError` still maps to `502`
  `provider_error` in the presentation error handler; no keys or stack
  traces leak. No route, DTO, or container change is needed.

### 3. Wizard presentation

- **Example block:** `ScaffoldView` renders `step.example` in a distinct,
  labelled block (`Example` heading) between the prompt and the input,
  styled with the `--bn-*` calm tokens only. Always visible (not collapsible).
  It is never the input's `placeholder`, never writes into `stepValue`, and
  never counts toward the required-answer check.
- **`Suggest with AI` on every step:** the button's `v-if="step.suggestWithAi"`
  condition is removed. While a request is in flight the button is disabled;
  the existing `suggestError` alert and candidate panel are kept.
- **Insert, don't overwrite:** the candidate panel button becomes
  **"Insert suggestion"**. It inserts the suggestion at the caret of the
  focused `input`/`textarea` (via `selectionStart`/`selectionEnd` and
  `setRangeText`); when the field is unfocused or has no caret position, it
  appends — separated by a space for `text`, a newline for `longform`/`list`.
  After insertion the field is refocused and the caret placed after the
  inserted text. The user still edits and saves explicitly.
  For `select` steps (none shipped today) insertion behaves as `text`.
- **`list` input (prerequisite gap):** `ScaffoldView` currently renders no
  input for `list` steps, so `snowflake/scene-list` cannot be answered or
  suggested into at all. Add a `textarea` (one item per line); on submit,
  split on newlines, trim each line, drop blank lines, and pass a string
  array (matching the engine's existing `list` validation). Inserting a
  suggestion appends its lines the same way.
- **Stale suggestions:** `lastSuggestion` is cleared when an answer is
  submitted and when the current step changes, so a candidate for one step
  can never be inserted into another.

## Code Style

Same conventions as `SPEC.md` (PascalCase classes/types, kebab-case files,
named exports, no `any` without justification, domain errors typed and
translated only in presentation). One example of the new prompt builder,
showing where prompt logic lives — application layer, pure function, no I/O:

```ts
// apps/api/src/application/methods/use-cases.ts
export function buildStepSuggestionPrompt(input: {
  method: MethodDefinition;
  step: MethodStep;
  priorAnswers: Array<{ title: string; value: unknown }>;
}): LlmRequest["messages"] {
  const instruction =
    input.step.prompt ??
    `Write a candidate answer for the "${input.step.title}" step of the "${input.method.name}" method. Guidance: ${input.step.guidance} Input kind: ${input.step.input.type}.` +
      (input.step.input.type === "list" ? " Return one item per line." : "");
  const context = input.priorAnswers
    .map((a) => `${a.title}: ${Array.isArray(a.value) ? a.value.join("; ") : String(a.value)}`)
    .join("\n");
  return [
    { role: "system", content: "You are a fiction-structure assistant. Produce one candidate, never final prose." },
    { role: "user", content: context === "" ? instruction : `${instruction}\n\nEarlier answers:\n${context}` },
  ];
}
```

## Testing Strategy

Vitest everywhere; domain/application logic test-first. Tests live next to
the workspace they cover (`apps/api/test/`, `apps/web/test/`,
`packages/shared/test/`).

- **Prompt builder (unit, application layer):** explicit `prompt` used
  verbatim; derived prompt contains method name, step title, guidance, and
  input kind; `list` steps get the one-per-line instruction; prior answers
  appear in method order, current/future answers excluded, list values
  joined with `; `; no prior answers → no `Earlier answers:` section.
- **HTTP integration (`fastify.inject`, `FakeLlmProvider`):** suggest
  succeeds (`200`, `[fake-suggestion]` content) for a previously gated step
  such as `save-the-cat/setup`; unknown `stepKey` → `404`; cross-user
  isolation unchanged. The existing "only for `suggestWithAi` steps" test is
  replaced, not deleted, by this case.
- **Catalog contract:** every step of all five shipped methods has a
  non-blank `example` of at most 280 characters; no fixture contains a
  `suggestWithAi` key. The existing engine contract test (all five methods
  plus a synthetic sixth) passes unchanged except test literals gaining the
  new required `example` field.
- **AI round-trip:** `ai.provider.test.ts` selects its scaffold step by key
  (e.g. `opening-image`) instead of by the removed flag; the mock-server
  assertions (model, bearer token) are unchanged.
- **Web:** store test that `answer()` and step change clear
  `lastSuggestion`; component test for `ScaffoldView` asserting the example
  block renders and the Suggest button is present on a step without a
  `prompt`, and that inserting with a caret set splices text instead of
  replacing it. If the component test proves impractical for caret control,
  that one behaviour is covered by the mandatory headless-Chrome visual
  check (AGENTS.md) instead, and the spec is updated to say so.
- **Gates before commit:** `pnpm lint && pnpm test && pnpm typecheck`,
  plus the visual check for the wizard.

## Boundaries

**Always:**

- Keep the dependency direction intact and methods data-only: `example` and
  prompts live in fixtures / the application-layer builder, never hardcoded
  in the domain engine.
- Keep AI assistive: suggestion and example never auto-fill, auto-accept,
  or count as answers; every suggestion is user-initiated.
- Scope every scaffold lookup by `userId` (derived from the JWT) and
  `bookId`; prior-answer context never crosses sessions or books.

**Ask first:**

- Reintroducing a per-step opt-in/out flag for AI (e.g. `suggestWithAi`)
  or making `example` optional again.
- Adding a new `input` type or a sixth catalog method.
- Changing the suggestion response shape, adding streaming, or adding a
  provider beyond the OpenAI-compatible adapter.
- Changing the 280-character example bar or the insert-at-cursor behaviour.

**Never:**

- Auto-accept AI output, pre-fill answers from examples, or generate
  suggestions in the background.
- Leak API keys or provider stack traces in logs or responses.
- Hardcode a method's steps, examples, or prompts in domain code.
- Implement collaboration, billing, export, or other out-of-scope items
  from AGENTS.md.

## Success Criteria

1. Every step of all five catalog methods renders an `Example` block and a
   `Suggest with AI` button; no step is gated by a flag.
2. `POST /api/books/:bookId/scaffold/suggest` returns `200` with a
   candidate for every step key in every method (verified against the fake
   provider); unknown `stepKey` returns `404`.
3. Derived prompts include method name, step title, guidance, and input
   kind, and include only preceding steps' answers; explicit `prompt`s are
   used verbatim (unit tests on the builder).
4. Every catalog step has a non-blank `example` ≤ 280 characters; the
   catalog contract test fails if one is removed or blanked.
5. Inserting a suggestion preserves existing input: with a caret in the
   middle of text, the suggestion is spliced in; unfocused, it appends.
   The example never appears in the input and never satisfies a required
   answer.
6. `snowflake/scene-list` can be answered (one item per line) and suggested
   into, matching the engine's `list` validation.
7. `pnpm lint && pnpm test && pnpm typecheck` pass; headless-Chrome visual
   check shows the example block and suggestion flow on at least one
   explicit-prompt step and one derived-prompt step.

## Open Questions

None. The 280-character example bar, the `suggestWithAi` removal, and the
"Insert suggestion" label are recorded decisions in this spec; reopening any
of them requires owner approval (see Boundaries → Ask first).
