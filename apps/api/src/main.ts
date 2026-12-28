import { loadEnv, resolveJwtSecret } from "./config/env.js";
import { ENV_FILE, MIGRATIONS_DIR } from "./config/paths.js";

// Load apps/api/.env into process.env before validating it. tsx/node do not
// auto-load .env; without this the file is silently ignored (e.g. PORT).
try {
  process.loadEnvFile(ENV_FILE);
} catch {
  // .env is optional: production may supply real environment variables instead.
}
import { buildContainer } from "./container.js";
import { buildServer } from "./presentation/http/server.js";
import { LmStudioProvider } from "./infrastructure/ai/lmstudio-provider.js";
import { OpenAiCompatibleProvider } from "./infrastructure/ai/openai-compatible-provider.js";

const config = loadEnv();
const container = buildContainer({
  databasePath: config.DATABASE_PATH,
  jwtSecret: resolveJwtSecret(config),
  migrationsDir: MIGRATIONS_DIR,
  llm:
    config.AI_PROVIDER === "lmstudio"
      ? new LmStudioProvider({
          // The native API takes the server root, not the /v1 suffix.
          baseUrl: config.AI_BASE_URL.replace(/\/v1\/?$/, ""),
          model: config.AI_MODEL,
          reasoning: config.AI_REASONING,
          timeoutMs: config.AI_TIMEOUT_MS,
        })
      : new OpenAiCompatibleProvider({
          baseUrl: config.AI_BASE_URL,
          model: config.AI_MODEL,
          apiKey: config.AI_API_KEY,
          timeoutMs: config.AI_TIMEOUT_MS,
        }),
});

const app = buildServer(container);

app
  .listen({ port: config.PORT, host: config.HOST })
  .then((address) => {
    // The Fastify logger is disabled (logger: false), so app.log is a no-op;
    // use console so startup success/failure is actually visible.
    console.log(`book-nodes api listening on ${address}`);
  })
  .catch((error) => {
    console.error("book-nodes api failed to start:", error);
    process.exit(1);
  });
