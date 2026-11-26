import mongoose from "mongoose";
import { env } from "./env.js";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.__mongooseCache || { conn: null, promise: null };
global.__mongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI environment variable is not defined");
  }

  // On Cloudflare Workers, sockets/promises cannot span across separate HTTP requests
  if (process.env.CF_WORKER === "1") {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect().catch(() => {});
    }
    cached.conn = null;
    cached.promise = null;
    return mongoose.connect(env.MONGODB_URI, {
      bufferCommands: false,
      maxPoolSize: 1,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 8000,
    });
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(env.MONGODB_URI, {
      bufferCommands: false,
      serverSelectionTimeoutMS: 10000,
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw err;
  }

  return cached.conn;
}

export async function disconnectWorkerDB(): Promise<void> {
  if (process.env.CF_WORKER === "1" && mongoose.connection.readyState !== 0) {
    await mongoose.disconnect().catch(() => {});
  }
}
