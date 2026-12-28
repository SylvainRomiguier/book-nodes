# Task list: Wizard step help — AI suggestion on every step + example per step

Tracked here per `tasks/plan.md`. Check off as completed; verification steps
are binding (a task is done only when its verification passes).
Spec: `SPEC-wizard-step-help.md`.

## Phase 1: Contract + catalog data

## Task 1: [DONE] `example` in the contract, `suggestWithAi` out, examples for all 46 steps

**Description:** Make `example` a required, non-blank field on
`MethodStep` (domain) and `methodStepSchema` (shared zod), remove
`suggestWithAi` from both, and author a short generic `example` (≤ 280
characters, one example line only for `list` steps) for every step of all
five catalog fixtures, removing every `suggestWithAi` key. Update the
existing test literals that construct `MethodStep` values
(`methods.engine.test.ts`). Add the catalog contract test asserting
non-blank, ≤ 280 characters, and no `suggestWithAi` key in any fixture.

**Acceptance criteria:**
- [x] `MethodStep` and `methodStepSchema` require `example` (missing or
      whitespace-only fails validation) and no longer declare `suggestWithAi`
- [x] All 46 steps across the five fixtures have an `example`; no fixture
      contains a `suggestWithAi` key; the seven existing `prompt`s are kept verbatim
- [x] Catalog contract test fails if an example is removed, blanked, or
      exceeds 280 characters
- [x] Engine contract test (all five methods + synthetic sixth) passes with
      only test literals updated

**Verification:**
- [x] `pnpm --filter @book-nodes/shared build && pnpm --filter @book-nodes/api test` green
- [x] `pnpm typecheck` green (both apps pick up the new required field)

**Dependencies:** None
**Files likely touched:**
- `packages/shared/src/index.ts`
- `apps/api/src/domain/methods/types.ts`
- `apps/api/src/methods/catalog/{save-the-cat,snowflake,heroes-journey,story-circle,seven-point}.json`
- `apps/api/test/methods.catalog.test.ts`
- `apps/api/test/methods.engine.test.ts`
**Estimated scope:** M

## Phase 2: Ungated, context-aware suggestions (backend)

## Task 2: [DONE] Pure prompt builder + drop the `SuggestForStep` gate

**Description:** Export a pure `buildStepSuggestionPrompt({ method, step,
priorAnswers })` from `apps/api/src/application/methods/use-cases.ts`
returning `LlmRequest["messages"]`: system message unchanged; user message
is the step's explicit `prompt` verbatim if present, otherwise a derived
instruction containing, in order, method name, step title, guidance, and
input kind (plus "one item per line" for `list` steps); prior answers
appended as `Title: value` lines (list values joined with `; `) under an
`Earlier answers:` section, omitted entirely when there are none.
`SuggestForStep` drops the `suggestWithAi` gate (and the now-unused
`DomainInvariantError` import), keeps the session/method/step 404s and
`userId`/`bookId` scoping, and filters `session.answers` to steps preceding
the requested step in method order before building the prompt. Replace the
HTTP test "only for `suggestWithAi` steps" with suggest-succeeds on a
previously gated step (e.g. `save-the-cat/setup`); make
`ai.provider.test.ts` select its step by key (e.g. `opening-image`).

**Acceptance criteria:**
- [x] Unit tests: explicit `prompt` used verbatim; derived prompt contains
      method name, step title, guidance, and input kind; `list` steps get
      the one-per-line instruction; prior answers appear in method order,
      current/future answers excluded, list values joined with `; `; no
      prior answers → no `Earlier answers:` section
- [x] HTTP test: `POST .../scaffold/suggest` returns 200 with
      `[fake-suggestion]` content for a previously gated step; unknown
      `stepKey` → 404; cross-user isolation unchanged
- [x] `grep -rn suggestWithAi apps packages --exclude-dir=dist` returns nothing
- [x] Response handling unchanged: `{ suggestion }`, provider error → 502 `provider_error`

**Verification:**
- [x] `pnpm --filter @book-nodes/api test` green
- [x] `pnpm lint` green

**Dependencies:** Task 1
**Files likely touched:**
- `apps/api/src/application/methods/use-cases.ts`
- `apps/api/test/methods.http.test.ts`
- `apps/api/test/ai.provider.test.ts`
- `apps/api/test/methods.use-cases.test.ts` (new, or prompt-builder tests added to an existing suite)
**Estimated scope:** M

## Checkpoint: Backend
- [x] `pnpm --filter @book-nodes/api test`, `pnpm lint`, `pnpm typecheck` green
- [x] HTTP suggest returns 200 for a previously gated step; unknown `stepKey` → 404
- [x] Review with human before proceeding to the web slice

## Phase 3: Wizard presentation

## Task 3: [DONE] Example block, Suggest on every step, stale-suggestion clearing

**Description:** In `ScaffoldView.vue`, render `step.example` in a
labelled, always-visible `Example` block (calm `--bn-*` tokens only)
between the prompt and the input — never as a `placeholder`, never written
into `stepValue`, never counting toward the required check. Remove the
`v-if="step.suggestWithAi"` condition from the Suggest button; disable it
while a request is in flight. Clear `lastSuggestion` in the scaffold store
when `answer()` completes and when the current step changes (watcher on
`step.key` in the view), so a candidate for one step can never be inserted
into another.

**Acceptance criteria:**
- [x] Example block renders on every step; `stepValue` stays empty and
      Save & continue stays disabled with only the example shown
- [x] Suggest with AI button is present on a step without a `prompt`, and
      is disabled while a suggestion request is in flight
- [x] Store test: `answer()` and step change clear `lastSuggestion`

**Verification:**
- [x] `pnpm --filter @book-nodes/web test` green
- [x] `pnpm --filter @book-nodes/web typecheck` green

**Dependencies:** Task 1 (example DTO), Task 2 (ungated suggest)
**Files likely touched:**
- `apps/web/src/views/ScaffoldView.vue`
- `apps/web/src/stores/scaffold.ts`
- `apps/web/test/scaffold.store.test.ts` (new) and/or a `ScaffoldView` component test
**Estimated scope:** M

## Task 4: [DONE] Insert-at-cursor + `list` input for `snowflake/scene-list`

**Description:** Rename the candidate panel's "Use as answer" button to
**"Insert suggestion"**: splice the suggestion at the focused
`input`/`textarea`'s caret via `selectionStart`/`selectionEnd` +
`setRangeText`, then refocus and place the caret after the inserted text;
when unfocused or caret-less, append — space for `text`/`select`, newline
for `longform`/`list`. Add a `textarea` (one item per line) for `list`
steps; on submit, split on newlines, trim, drop blank lines, and pass a
string array (matching the engine's existing `list` validation), with the
required check applied to the parsed array. Inserting into a `list` field
appends its lines the same way.

**Acceptance criteria:**
- [x] Inserting with a caret in the middle splices text without replacing
      existing input; unfocused, the suggestion is appended with the
      kind-appropriate separator
- [x] `snowflake/scene-list` can be answered (one item per line) and a
      suggestion can be inserted into it; blank lines are dropped and an
      all-blank field cannot be saved
- [x] The user still edits and saves explicitly — no auto-accept anywhere

**Verification:**
- [x] `pnpm --filter @book-nodes/web test` green (component test for caret
      splice if jsdom permits; otherwise this behaviour is covered by the
      Checkpoint visual check and the spec is updated to say so)
- [x] `pnpm --filter @book-nodes/web typecheck` green

**Dependencies:** Task 3
**Files likely touched:**
- `apps/web/src/views/ScaffoldView.vue`
- `apps/web/test/` (component test, if feasible)
**Estimated scope:** M

## Checkpoint: Complete
- [x] `pnpm lint && pnpm test && pnpm typecheck` all green
- [x] Headless-Chrome visual check (per `AGENTS.md`: `pnpm dev`, seed,
      capture): wizard shows the Example block and a working suggestion
      flow on at least one explicit-prompt step and one derived-prompt step;
      `snowflake/scene-list` renders a textarea
- [x] All `SPEC-wizard-step-help.md` success criteria 1–7 met
- [x] Ready for owner review
