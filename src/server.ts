import app from "./app.js";
import { connectDB } from "./config/db.js";
import { env, validateRuntimeEnv } from "./config/env.js";

async function startServer() {
  try {
    validateRuntimeEnv();
    await connectDB();
    console.log("Connected to MongoDB successfully");

    app.listen(env.PORT, () => {
      console.log(`SalonBook Express API listening on port ${env.PORT}`);
    });
  } catch (error) {
    console.error("Failed to start SalonBook server:", error);
    process.exit(1);
  }
}

startServer();
