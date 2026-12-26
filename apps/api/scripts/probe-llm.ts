import { OpenAiCompatibleProvider } from "../src/infrastructure/ai/openai-compatible-provider.js";

const provider = new OpenAiCompatibleProvider({
  baseUrl: process.env.AI_BASE_URL ?? "http://127.0.0.1:1234/v1",
  model: process.env.AI_MODEL ?? "qwen/qwen4-35b-a3b",
  timeoutMs: 60000,
});

const response = await provider.complete({
  messages: [{ role: "user", content: "Reply with exactly: book-nodes round-trip OK" }],
});
console.log("ROUND-TRIP:", JSON.stringify(response.content));
