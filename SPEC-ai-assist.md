# Spec: ai-assist

**Status:** proposed — pending owner review. **Map id:** `ai-assist` (see `CAPABILITY-MAP.md`).
The `expand` amendment (2026-12-26) was approved and implemented by the owner in-session.
**Depends on:** `identity`. Consumed type-only by `methods` and `binder`.

## Objective

A single provider-agnostic port for all LLM access, with an OpenAI-compatible
adapter (LM Studio locally first). AI is **assistive, never autonomous**: every
call is user-initiated, and model output is a candidate the user accepts.

## Domain model / port

```ts
// apps/api/src/domain/ai/llm-provider.ts — the only LLM abstraction
export interface LlmProvider {
  complete(request: LlmRequest): Promise<LlmResponse>;
}
export interface LlmRequest {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  model?: string;        // overrides config default
  temperature?: number;
  maxTokens?: number;
}
export interface LlmResponse {
  content: string;
  model: string;
  finishReason?: string;
}
```

No provider SDK appears in the domain or application layers. `methods` and
`binder` depend on this interface (type-only) until the adapter module lands.

## Adapter (infrastructure)

- `OpenAiCompatibleProvider`: POST `{baseUrl}/chat/completions` with
  `Authorization: Bearer {apiKey}` when set. Config from env:
  - `AI_BASE_URL` (default `http://127.0.0.1:1234/v1` — LM Studio)
  - `AI_MODEL` (default e.g. `local-model`; LM Studio ignores unknown models)
  - `AI_API_KEY` (optional; absent for local LM Studio)
  - timeout + retry-once on 5xx/timeout; errors mapped to typed
    `LlmProviderError` (no stack traces or keys leak to clients).

## Application actions (use cases)

- `SuggestForStep` (called by `methods`): builds the prompt from a scaffold
  step's `prompt`/`guidance` → returns candidate text.
- `TextAction` (called by `binder`): `generate` | `continue` | `rewrite` |
  `critique` | `expand` over user-selected text → returns candidate text.

### `expand` — length-controlled drafting (added 2026-12-26, owner decision)

Writes a full text from a base text at a user-chosen length. Owner decisions:
the length unit is **word count** (not raw lines — line count is unreliable in
prose); the base text is the **selection, else the whole document** (same
source rule as the existing actions: `selection ?? item.content ?? title`);
the UI exposes it as a **5th button** next to a number input, additive to the
existing four actions.

- `RunTextAction.execute` gains `targetWords?: number` (only meaningful for
  `expand`). Validation at the HTTP boundary (zod): integer, 25–5000;
  `expand` without `targetWords` defaults to 300. Domain rejects out-of-range
  values with a typed `InvalidTargetWordsError`.
- Prompt: instruct the model to expand the base passage into prose of
  approximately `targetWords` words, preserving its voice, events, and point
  of view; add nothing that contradicts the base. Still one candidate, still
  never auto-applied.
- Token budget: `maxTokens = clamp(Math.round(targetWords * 1.5), 512, 4096)`
  so the model is not cut off mid-prose; the word target stays in the prompt.
- Other actions ignore `targetWords`; sending it with a non-`expand` action is
  a 400.

## Acceptance criteria

1. Against a running LM Studio, a scaffold-step suggestion and a selected-text
   action both return model output end-to-end (integration test with a mocked
   OpenAI-compatible server; manual check against LM Studio documented).
2. Swapping provider/model is a config change (`AI_BASE_URL`, `AI_MODEL`) — no
   code change, verified by the contract test running against a second
   OpenAI-compatible mock.
3. Provider failures surface as `502` with a typed error code; API keys never
   appear in logs or responses.
4. No background/autonomous generation exists in the codebase (grep-checked
   boundary: no scheduled jobs call `LlmProvider`).
5. `expand`: POST `{action: "expand", targetWords: 500}` on an item returns a
   candidate whose prompt contained the target and the base text (asserted via
   the mock server); the candidate is shown as a suggestion and only enters
   the document on explicit accept (unchanged assistive contract).
6. `targetWords` outside 25–5000, non-integer, or sent with a non-`expand`
   action → 400 with a typed error; omitted on `expand` → 300-word default.
7. UI: AiPanel shows the four existing buttons unchanged plus an "Expand"
   button and a word-count number input (default 300, min 25, max 5000);
   the input is disabled for the other four actions' runs. Verified rendered
   via the headless-Chrome visual-check workflow (AGENTS.md).

## Affected surfaces (for the implementer)

- `apps/api/src/application/binder/ai-actions.ts`: `"expand"` in `TextAction`,
  instruction text, `targetWords` validation → `maxTokens`.
- `apps/api/src/presentation/http/routes/binder.routes.ts`: `aiSchema` gains
  `targetWords` (zod int 25–5000 optional) + cross-field rule.
- `packages/shared/src/index.ts`: request schema/type for the AI action.
- `apps/web/src/api/client.ts` + `apps/web/src/components/AiPanel.vue`: 5th
  button, number input, busy/error states reused as-is.
- Tests: domain/use-case (prompt content, clamping, default, rejections),
  HTTP route test, existing suites stay green.

## Boundaries (module-specific)

- Always: all LLM access goes through the `LlmProvider` port.
- Ask first: new providers, streaming, prompt templates beyond MVP.
- Never: autonomous generation; provider SDK imports outside infrastructure.
