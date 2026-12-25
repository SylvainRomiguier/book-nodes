import { loadEnv, resolveJwtSecret } from "./config/env.js";
import { MIGRATIONS_DIR } from "./config/paths.js";
import { buildContainer } from "./container.js";
import { buildServer } from "./presentation/http/server.js";

const config = loadEnv();
const container = buildContainer({
  databasePath: config.DATABASE_PATH,
  jwtSecret: resolveJwtSecret(config),
  migrationsDir: MIGRATIONS_DIR,
});

const app = buildServer(container);

app
  .listen({ port: config.PORT, host: config.HOST })
  .then((address) => {
    app.log.info(`book-nodes api listening on ${address}`);
  })
  .catch((error) => {
    app.log.error(error);
    process.exit(1);
  });
