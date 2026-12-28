import { LlmProviderError, type LlmProvider, type LlmRequest, type LlmResponse } from "../../domain/ai/llm-provider.js";

export type LmStudioReasoning = "off" | "low" | "medium" | "high" | "on" | "xhigh";

export interface LmStudioConfig {
  /** LM Studio server root, e.g. http://127.0.0.1:1234 (no /v1 suffix). */
  baseUrl: string;
  model: string;
  reasoning: LmStudioReasoning;
  timeoutMs: number;
}

/** Codes that justify a single retry. */
const RETRYABLE_CODES = new Set(["timeout", "network", "server_error"]);

/**
 * Native LM Studio adapter (POST /api/v1/chat). Unlike the OpenAI-compatible
 * shim, this endpoint honours the `reasoning` setting — essential for
 * reasoning models, which otherwise burn the whole token budget thinking
 * and return empty content. Current callers send exactly one system message
 * plus user messages, which map onto `system_prompt` and `input` text items.
 */
export class LmStudioProvider implements LlmProvider {
  private readonly baseUrl: string;

  constructor(private readonly config: LmStudioConfig) {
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
      const system = request.messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n\n");
      const input = request.messages
        .filter((m) => m.role === "user")
        .map((m) => ({ type: "text" as const, content: m.content }));

      let response: Response;
      try {
        response = await fetch(`${this.baseUrl}/api/v1/chat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            model: request.model ?? this.config.model,
            input,
            ...(system === "" ? {} : { system_prompt: system }),
            reasoning: this.config.reasoning,
            max_output_tokens: request.maxTokens ?? 1024,
            store: false,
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
        throw new LlmProviderError(`provider responded ${response.status}`, code);
      }

      const payload = (await response.json()) as {
        model_instance_id?: string;
        output?: { type?: string; content?: unknown }[];
      };
      const content = (payload.output ?? [])
        .filter((item) => item.type === "message" && typeof item.content === "string")
        .map((item) => item.content as string)
        .join("\n\n");
      if (content === "") {
        throw new LlmProviderError("malformed provider response", "malformed_response");
      }
      return { content, model: payload.model_instance_id ?? this.config.model };
    } finally {
      clearTimeout(timer);
    }
  }
}
