import { loadEnv } from "./config/env.js";
import { buildServer } from "./presentation/http/server.js";

const config = loadEnv();
const app = buildServer();

app
  .listen({ port: config.PORT, host: config.HOST })
  .then((address) => {
    app.log.info(`book-nodes api listening on ${address}`);
  })
  .catch((error) => {
    app.log.error(error);
    process.exit(1);
  });
