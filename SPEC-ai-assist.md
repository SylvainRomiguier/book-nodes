# Spec: ai-assist

**Status:** proposed — pending owner review. **Map id:** `ai-assist` (see `CAPABILITY-MAP.md`).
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
  `critique` over user-selected text → returns candidate text.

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

## Boundaries (module-specific)

- Always: all LLM access goes through the `LlmProvider` port.
- Ask first: new providers, streaming, prompt templates beyond MVP.
- Never: autonomous generation; provider SDK imports outside infrastructure.
