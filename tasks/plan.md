# Implementation Plan: Wizard step help — AI suggestion on every step + example per step

**Status:** pending owner review. Plan only — no code changed.
**Spec:** `SPEC-wizard-step-help.md` (proposed, pending owner review).
**Supersedes:** the MVP plan, archived unchanged at `tasks/archive/plan.md` /
`tasks/archive/todo.md` (Checkpoint H was checked; some acceptance boxes there
were stale, which is why it was archived rather than edited).

## Overview

Every one of the 46 catalog steps (15 Save the Cat, 12 Hero's Journey,
8 Story Circle, 7 Seven-Point, 4 Snowflake) currently offers an AI
suggestion only when flagged `suggestWithAi` — 7 steps do, 39 don't — and
no step shows an example of the expected answer shape. This feature adds a
required static `example` to every step, removes the `suggestWithAi` gate so
`Suggest with AI` works on every step (deriving a prompt from title +
guidance + input kind, with prior answers as context), renders the example
in the wizard, and makes inserting a suggestion splice at the caret instead
of overwriting. It also fixes the prerequisite gap that `list` steps
(Snowflake `scene-list`) have no input at all. AI stays assistive: nothing
is pre-filled or auto-accepted.

## Dependency graph

```text
packages/shared methodStepSchema ──► apps/api catalog loader (boot validation)
        │                                    │
        └──► MethodStep (domain type) ──► ScaffoldView renders step.example
                                               │
apps/api/src/methods/catalog/*.json (46 examples)
        │
        └──► catalog contract test (≤280 chars, non-blank, no suggestWithAi)
                                               │
SuggestForStep ──► buildStepSuggestionPrompt (pure, application layer)
  uses session.answers (already persisted)     │
        │                                      │
        └──► HTTP suggest (ungated, 404s kept) ──► ScaffoldView Suggest button
                                               │
apps/web store: clear lastSuggestion ──────────┘
```

Shared contract and catalog data are the foundation: the loader validates
every fixture at boot, so the `example` requirement cannot land before the
46 examples exist. The prompt builder is independent of the catalog data
except through the `MethodStep` type. The web slice consumes both the new
DTO field and the ungated suggest endpoint.

## Architecture decisions

1. **Methods stay data.** `example` lives in the JSON fixtures; prompt
   derivation lives in a pure, exported `buildStepSuggestionPrompt` in the
   application layer (unit-testable without I/O). No domain-engine change,
   no method-specific code.
2. **No new port, route, DTO, or container change.** `SuggestForStep`
   keeps its signature, `userId`/`bookId` scoping, and 404s; only the
   `DomainInvariantError` gate goes (remove the now-unused import).
   Prior-answer context is filtered by *method order* (index of the step in
   `method.steps`), not answer-arrival order, and never includes the
   current or later steps, or answers from another book/session.
3. **`example` enforcement is two-layered:** the shared zod schema makes it
   required and rejects missing/blank values (so the loader fails boot
   loudly, like a missing title); the catalog contract test additionally
   enforces the ≤ 280-character bar and non-blank content for all five
   shipped methods. The domain `MethodStep` type gains `example: string`
   and loses `suggestWithAi?: boolean`.
4. **Insert, don't overwrite.** The candidate panel's button becomes
   "Insert suggestion", splicing at the focused field's caret via
   `selectionStart`/`selectionEnd` + `setRangeText`, appending (space for
   `text`, newline for `longform`/`list`) when unfocused. The example is
   never a `placeholder`, never written into `stepValue`, and never counts
   toward the required-answer check.
5. **Stale suggestions cleared on answer and on step change.** Clearing in
   `store.answer()` covers the normal advance; a watcher on `step.key` in
   the view covers other transitions (e.g. reload onto a different step).

## Task list

Full task blocks (acceptance criteria, verification, files, sizes) live in
`tasks/todo.md`. Ordered index:

### Phase 1: Contract + catalog data
- [ ] Task 1: `example` in the contract, `suggestWithAi` out, examples for all 46 steps

### Phase 2: Ungated, context-aware suggestions (backend)
- [ ] Task 2: Pure prompt builder + drop the `SuggestForStep` gate

### Checkpoint: Backend
- [ ] `pnpm --filter @book-nodes/api test`, `pnpm lint`, `pnpm typecheck` green
- [ ] HTTP suggest returns 200 for a previously gated step; unknown `stepKey` → 404

### Phase 3: Wizard presentation
- [ ] Task 3: Example block, Suggest on every step, stale-suggestion clearing
- [ ] Task 4: Insert-at-cursor + `list` input for `snowflake/scene-list`

### Checkpoint: Complete
- [ ] `pnpm lint && pnpm test && pnpm typecheck` green
- [ ] Headless-Chrome visual check: wizard with example block + suggestion flow on one explicit-prompt step and one derived-prompt step

## Risks and mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| 46 hand-written examples drift past the 280-char bar or read as story content instead of shape | Med | Contract test enforces ≤ 280 + non-blank on every step; spec bar: generic shape illustration, one example line only for `list` steps |
| Caret handling (`selectionStart`/`setRangeText`) is hard to exercise in jsdom | Med | Store/component tests for what is testable; the spec's fallback applies — the splice behaviour is then covered by the mandatory headless-Chrome visual check and the spec is updated to say so |
| Prior-answer context leaks across books/sessions or includes current/future answers | High | Filter strictly by method-order index against the current session's answers; unit tests assert exclusion of current/future answers and `; `-joined list values; `userId`/`bookId` scoping unchanged |
| Removing `suggestWithAi` breaks a missed consumer (e.g. `ai.provider.test.ts` selects its step by the flag) | Med | `grep -rn suggestWithAi apps packages` (excluding `dist/`) must be empty when done; Task 2 updates the two test sites |
| Example block accidentally pre-fills or satisfies required checks | Med | Acceptance criteria assert `stepValue` stays empty and Save stays disabled with only an example shown |

## Open questions

None — all decisions (280-char bar, `suggestWithAi` removal, "Insert
suggestion" label, insert-at-cursor, derived prompts with prior answers)
are recorded in `SPEC-wizard-step-help.md` (owner, 2026-12-27). Reopening
any of them needs owner approval.
