import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import multer from "multer";
import { ZodError } from "zod";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";

export const notFoundHandler = (req: Request, res: Response): void => {
  res.status(404).json({
    success: false,
    error: {
      message: `Route ${req.method} ${req.originalUrl} not found`,
      code: "ROUTE_NOT_FOUND",
    },
  });
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        message: err.message,
        code: err.code,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      success: false,
      error: {
        message: firstIssue?.message || "Invalid request payload",
        code: "VALIDATION_ERROR",
        details: err.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Image file size must be 5 MB or smaller"
        : err.message;
    res.status(400).json({
      success: false,
      error: {
        message,
        code: "UPLOAD_ERROR",
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      success: false,
      error: {
        message: `Invalid ${err.path} identifier`,
        code: "INVALID_ID",
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const firstError = Object.values(err.errors)[0];
    res.status(400).json({
      success: false,
      error: {
        message: firstError?.message || "Database validation failed",
        code: "VALIDATION_ERROR",
      },
    });
    return;
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  ) {
    res.status(409).json({
      success: false,
      error: {
        message: "This record conflicts with an existing active entry",
        code: "DUPLICATE_ENTRY",
      },
    });
    return;
  }

  const message =
    err instanceof Error ? err.message : "An unexpected server error occurred";
  if (env.NODE_ENV !== "test") {
    console.error("Unhandled Server Error:", err);
  }

  res.status(500).json({
    success: false,
    error: {
      message: env.NODE_ENV === "production" ? "Internal server error" : message,
      code: "INTERNAL_ERROR",
    },
  });
};
