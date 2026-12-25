import { createInterface } from "node:readline";
import { loadEnv, resolveJwtSecret } from "../config/env.js";
import { MIGRATIONS_DIR } from "../config/paths.js";
import { buildContainer } from "../container.js";
import { AlreadyBootstrappedError } from "../domain/identity/errors.js";

/**
 * Interactive use gets a readline prompt (with hidden echo on a TTY). Piped
 * stdin is read whole: readline's per-question callbacks are unreliable
 * against a closed pipe.
 */
async function readCredentials(): Promise<{ login: string; password: string }> {
  if (process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const ask = (prompt: string): Promise<string> =>
      new Promise((resolve) => rl.question(prompt, resolve));
    const login = await ask("admin login: ");
    process.stdout.write("admin password: ");
    const original = process.stdout.write.bind(process.stdout);
    process.stdout.write = (() => true) as typeof process.stdout.write;
    let password: string;
    try {
      password = await ask("");
    } finally {
      process.stdout.write = original;
      process.stdout.write("\n");
    }
    rl.close();
    return { login, password };
  }

  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  const lines = Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
  return { login: lines[0] ?? "", password: lines[1] ?? "" };
}

async function main(): Promise<void> {
  const config = loadEnv();
  const container = buildContainer({
    databasePath: config.DATABASE_PATH,
    jwtSecret: resolveJwtSecret(config),
    migrationsDir: MIGRATIONS_DIR,
  });

  const { login, password } = await readCredentials();

  try {
    await container.bootstrapAdmin.execute({ login, password });
    process.stdout.write(`admin created for ${login.trim().toLowerCase()}\n`);
  } catch (error) {
    if (error instanceof AlreadyBootstrappedError) {
      process.stderr.write(
        "this instance already has users; add accounts via an admin invite instead\n",
      );
      process.exitCode = 1;
      return;
    }
    throw error;
  } finally {
    container.db.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
