import { env as workerEnv } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import app from "./app.js";

// Hydrate process.env from Cloudflare Worker bindings/secrets
for (const [key, value] of Object.entries(workerEnv as unknown as Record<string, unknown>)) {
  if (typeof value === "string" && !process.env[key]) {
    process.env[key] = value;
  }
}

app.listen(3000);

export default httpServerHandler({ port: 3000 });
