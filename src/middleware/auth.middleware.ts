import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { User, type UserRole } from "../models/User.js";
import { ForbiddenError, UnauthorizedError } from "../utils/AppError.js";

let remoteJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getRemoteJwks(): ReturnType<typeof createRemoteJWKSet> {
  if (!remoteJwks) {
    remoteJwks = createRemoteJWKSet(new URL(env.BETTER_AUTH_JWKS_URL));
  }
  return remoteJwks;
}

export type JwtVerifier = (token: string) => Promise<JWTPayload>;

const defaultJwtVerifier: JwtVerifier = async (token: string) => {
  const { payload } = await jwtVerify(token, getRemoteJwks(), {
    issuer: env.BETTER_AUTH_URL,
  });
  return payload;
};

let activeJwtVerifier: JwtVerifier = defaultJwtVerifier;

export function setJwtVerifierForTesting(verifier?: JwtVerifier): void {
  activeJwtVerifier = verifier || defaultJwtVerifier;
}

async function resolveUserFromPayload(payload: JWTPayload) {
  const candidateId =
    typeof payload.sub === "string"
      ? payload.sub
      : typeof payload.id === "string"
        ? payload.id
        : undefined;

  if (candidateId && mongoose.isValidObjectId(candidateId)) {
    const byId = await User.findById(candidateId).lean();
    if (byId) return byId;
  }

  if (typeof payload.email === "string" && payload.email.trim()) {
    return User.findOne({ email: payload.email.toLowerCase().trim() }).lean();
  }

  return null;
}

export const verifyJWT = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedError("Missing or malformed authorization header", "MISSING_TOKEN");
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError("Missing authentication token", "MISSING_TOKEN");
    }

    let payload: JWTPayload;
    try {
      payload = await activeJwtVerifier(token);
    } catch {
      throw new UnauthorizedError("Invalid or expired authentication token", "INVALID_TOKEN");
    }

    const userRecord = await resolveUserFromPayload(payload);
    if (!userRecord) {
      throw new UnauthorizedError("Authenticated user account was not found", "USER_NOT_FOUND");
    }

    if (userRecord.isBlocked) {
      throw new ForbiddenError(
        "Your account has been blocked by an administrator.",
        "ACCOUNT_BLOCKED"
      );
    }

    req.user = {
      id: userRecord._id.toString(),
      name: userRecord.name,
      email: userRecord.email,
      image: userRecord.image ?? "",
      role: userRecord.role,
      isBlocked: Boolean(userRecord.isBlocked),
      phone: userRecord.phone ?? "",
    };

    next();
  } catch (err) {
    next(err);
  }
};

export const requireRole =
  (...allowedRoles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError("Authentication required", "UNAUTHORIZED"));
      return;
    }

    if (req.user.isBlocked) {
      next(
        new ForbiddenError(
          "Your account has been blocked by an administrator.",
          "ACCOUNT_BLOCKED"
        )
      );
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new ForbiddenError(
          "You do not have permission to perform this action.",
          "INSUFFICIENT_ROLE"
        )
      );
      return;
    }

    next();
  };

export const requireAdmin = requireRole("admin");
export const requireCustomer = requireRole("customer");
