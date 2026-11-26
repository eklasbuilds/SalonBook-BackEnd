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
  get PORT(): number {
    return Number(process.env.PORT) || 5000;
  },
  get NODE_ENV(): string {
    return process.env.NODE_ENV || "development";
  },
  get MONGODB_URI(): string {
    return process.env.MONGODB_URI || "";
  },
  get BETTER_AUTH_URL(): string {
    return (process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
  },
  get BETTER_AUTH_JWKS_URL(): string {
    return (
      process.env.BETTER_AUTH_JWKS_URL ||
      `${(process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/+$/, "")}/api/auth/jwks`
    );
  },
  get BETTER_AUTH_SECRET(): string {
    return process.env.BETTER_AUTH_SECRET || "";
  },
  get CLIENT_URL(): string {
    return (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");
  },
  get ALLOWED_ORIGINS(): string[] {
    return parseOrigins(
      process.env.ALLOWED_ORIGINS,
      process.env.CLIENT_URL || "http://localhost:3000"
    );
  },
  get STRIPE_SECRET_KEY(): string {
    return process.env.STRIPE_SECRET_KEY || "";
  },
  get STRIPE_WEBHOOK_SECRET(): string {
    return process.env.STRIPE_WEBHOOK_SECRET || "";
  },
  get IMGBB_API_KEY(): string {
    return process.env.IMGBB_API_KEY || "";
  },
  get SEED_ADMIN_NAME(): string {
    return process.env.SEED_ADMIN_NAME || "SalonBook Admin";
  },
  get SEED_ADMIN_EMAIL(): string {
    return process.env.SEED_ADMIN_EMAIL || "admin@salonbook.com";
  },
  get SEED_ADMIN_PASSWORD(): string {
    return process.env.SEED_ADMIN_PASSWORD || "Admin@1234";
  },
};

export const validateRuntimeEnv = (): void => {
  const requiredKeys: Array<keyof typeof env> = ["MONGODB_URI"];
  const missing = requiredKeys.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
};
