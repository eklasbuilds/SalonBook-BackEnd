import dotenv from "dotenv";

dotenv.config();

const parseOrigins = (raw: string | undefined, fallback: string): string[] => {
  const value = raw?.trim() || fallback;
  return value
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
};

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGODB_URI: process.env.MONGODB_URI || "",
  BETTER_AUTH_URL: (process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/+$/, ""),
  BETTER_AUTH_JWKS_URL:
    process.env.BETTER_AUTH_JWKS_URL ||
    `${(process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/+$/, "")}/api/auth/jwks`,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || "",
  CLIENT_URL: (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, ""),
  ALLOWED_ORIGINS: parseOrigins(
    process.env.ALLOWED_ORIGINS,
    process.env.CLIENT_URL || "http://localhost:3000"
  ),
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || "",
  IMGBB_API_KEY: process.env.IMGBB_API_KEY || "",
  SEED_ADMIN_NAME: process.env.SEED_ADMIN_NAME || "SalonBook Admin",
  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || "admin@salonbook.com",
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || "Admin@1234",
};

export const validateRuntimeEnv = (): void => {
  const requiredKeys: Array<keyof typeof env> = ["MONGODB_URI"];
  const missing = requiredKeys.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
};
