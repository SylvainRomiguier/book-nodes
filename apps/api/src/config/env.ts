import { randomBytes } from "node:crypto";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_PATH: z.string().default("./data/book-nodes.db"),
  JWT_SECRET: z.string().min(16).optional(),
  AI_PROVIDER: z.enum(["openai-compatible", "lmstudio"]).default("openai-compatible"),
  AI_BASE_URL: z.string().default("http://127.0.0.1:1234/v1"),
  AI_MODEL: z.string().default("local-model"),
  AI_API_KEY: z.string().optional(),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),
  AI_REASONING: z.enum(["off", "low", "medium", "high", "on", "xhigh"]).default("low"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Parses and caches process.env against the schema. Fails fast on invalid env. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  if (parsed.data.NODE_ENV === "production" && parsed.data.JWT_SECRET === undefined) {
    throw new Error("JWT_SECRET is required when NODE_ENV=production");
  }
  cached = parsed.data;
  return cached;
}

/** Returns the cached env; throws if loadEnv() was never called. */
export function env(): Env {
  if (!cached) throw new Error("env() called before loadEnv()");
  return cached;
}

/**
 * JWT secret resolution: explicit secret wins; production requires one
 * (enforced in loadEnv); development falls back to a per-boot random secret
 * (tokens simply invalidate on restart, which is fine locally).
 */
export function resolveJwtSecret(config: Env): string {
  if (config.JWT_SECRET !== undefined) return config.JWT_SECRET;
  if (config.NODE_ENV === "production") {
    throw new Error("JWT_SECRET is required when NODE_ENV=production");
  }
  return randomBytes(32).toString("hex");
}
