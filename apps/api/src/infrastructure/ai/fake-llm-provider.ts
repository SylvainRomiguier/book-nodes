import type { LlmProvider, LlmRequest, LlmResponse } from "../../domain/ai/llm-provider.js";

/**
 * Deterministic stand-in for a real LLM provider, used by tests and local dev
 * until the OpenAI-compatible adapter lands (Task 15). Never autonomous: its
 * output is always a candidate the user accepts explicitly.
 */
export class FakeLlmProvider implements LlmProvider {
  readonly calls: LlmRequest[] = [];

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.calls.push(request);
    const last = request.messages.at(-1)?.content ?? "";
    return {
      content: `[fake-suggestion] ${last.slice(0, 120)}`,
      model: "fake-local",
      finishReason: "stop",
    };
  }
}
