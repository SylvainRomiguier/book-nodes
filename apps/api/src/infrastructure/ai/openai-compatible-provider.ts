import { LlmProviderError, type LlmProvider, type LlmRequest, type LlmResponse } from "../../domain/ai/llm-provider.js";

export interface OpenAiCompatibleConfig {
  /** Base URL of any OpenAI-compatible /chat/completions server (no trailing slash). */
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs: number;
}

/** Codes that justify a single retry. */
const RETRYABLE_CODES = new Set(["timeout", "network", "server_error"]);

/**
 * Talks to any OpenAI-compatible server (LM Studio, Ollama's OpenAI shim,
 * vLLM, ...) over plain fetch. Swapping providers is configuration, not code:
 * the container picks the implementation; this class never logs the API key.
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  private readonly baseUrl: string;

  constructor(private readonly config: OpenAiCompatibleConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    let lastError: LlmProviderError | undefined;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await this.#once(request);
      } catch (error) {
        lastError = error as LlmProviderError;
        if (!RETRYABLE_CODES.has(lastError.code)) break;
      }
    }
    throw lastError ?? new LlmProviderError("provider call failed", "network");
  }

  async #once(request: LlmRequest): Promise<LlmResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (this.config.apiKey) headers.authorization = `Bearer ${this.config.apiKey}`;

      let response: Response;
      try {
        response = await fetch(`${this.baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: request.model ?? this.config.model,
            messages: request.messages,
            temperature: request.temperature,
            max_tokens: request.maxTokens,
          }),
          signal: controller.signal,
        });
      } catch (error) {
        if ((error as Error)?.name === "AbortError") {
          throw new LlmProviderError("provider request timed out", "timeout");
        }
        throw new LlmProviderError("provider network error", "network");
      }

      if (!response.ok) {
        const code = response.status >= 500 ? "server_error" : "client_error";
        // The key is never part of the message; only the status is surfaced.
        throw new LlmProviderError(`provider responded ${response.status}`, code);
      }

      const payload = (await response.json()) as {
        model?: string;
        choices?: { message?: { content?: unknown }; finish_reason?: string }[];
      };
      const content = payload.choices?.[0]?.message?.content;
      if (typeof content !== "string") {
        throw new LlmProviderError("malformed provider response", "malformed_response");
      }
      return {
        content,
        model: payload.model ?? this.config.model,
        finishReason: payload.choices?.[0]?.finish_reason,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
