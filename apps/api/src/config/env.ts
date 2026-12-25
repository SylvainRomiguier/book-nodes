import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_PATH: z.string().default("./data/book-nodes.db"),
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
  cached = parsed.data;
  return cached;
}

/** Returns the cached env; throws if loadEnv() was never called. */
export function env(): Env {
  if (!cached) throw new Error("env() called before loadEnv()");
  return cached;
}
