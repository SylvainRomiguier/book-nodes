import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export interface MockOpenAi {
  baseUrl: string;
  requests: { body: Record<string, unknown>; authorization?: string }[];
  close(): Promise<void>;
}

interface MockOptions {
  status?: number;
  content?: string;
  delayMs?: number;
  /** When set, sent verbatim with the given status (default 200). */
  payload?: unknown;
}

/**
 * Minimal OpenAI-compatible /chat/completions server for contract tests.
 * Returns `content` verbatim so tests can prove which server answered.
 */
export function startMockOpenAi(options: MockOptions = {}): Promise<MockOpenAi> {
  const requests: MockOpenAi["requests"] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
      requests.push({ body, authorization: req.headers.authorization });
      const respond = (): void => {
        const status = options.status ?? 200;
        if (status >= 400) {
          res.writeHead(status, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: { message: "mock failure" } }));
          return;
        }
        res.writeHead(status, { "content-type": "application/json" });
        if (options.payload !== undefined) {
          res.end(JSON.stringify(options.payload));
          return;
        }
        res.end(
          JSON.stringify({
            model: (body.model as string) ?? "mock",
            choices: [{ message: { content: options.content ?? "mock content" }, finish_reason: "stop" }],
          }),
        );
      };
      if (options.delayMs) setTimeout(respond, options.delayMs);
      else respond();
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${port}/v1`,
        requests,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}
