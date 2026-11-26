import { env as workerEnv } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import app from "./app.js";
import { disconnectWorkerDB } from "./config/db.js";

// Hydrate process.env from Cloudflare Worker bindings/secrets
for (const [key, value] of Object.entries(workerEnv as unknown as Record<string, unknown>)) {
  if (typeof value === "string" && !process.env[key]) {
    process.env[key] = value;
  }
}

app.listen(3000);

const baseHandler = httpServerHandler({ port: 3000 });

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const response = await baseHandler.fetch!(request as never, env, ctx);
      const body = await response.arrayBuffer();
      return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    } finally {
      await disconnectWorkerDB();
    }
  },
} satisfies ExportedHandler<Env>;
