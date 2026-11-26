import cors from "cors";
import express from "express";
import helmet from "helmet";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { handleStripeWebhook } from "./controllers/payment.controller.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";
import appointmentRoutes from "./routes/appointment.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import serviceRoutes from "./routes/service.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import userRoutes from "./routes/user.routes.js";

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, "");
      if (
        env.ALLOWED_ORIGINS.includes(normalized) ||
        (env.NODE_ENV !== "production" && normalized.startsWith("http://localhost:"))
      ) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS origin not allowed: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

if (env.NODE_ENV !== "test") {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
    });
    next();
  });
}

// Health check
app.get("/health", (_req, res) => {
  res.json({
    success: true,
    service: "salonbook-server",
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

// Ensure MongoDB connection before API routes (important for serverless deployments)
app.use("/api", async (_req, _res, next) => {
  if (env.NODE_ENV === "test") {
    next();
    return;
  }
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// Stripe webhook MUST receive raw body BEFORE express.json()
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  handleStripeWebhook
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use("/api/services", serviceRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/users", userRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/upload", uploadRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
