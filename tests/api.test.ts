import { describe, expect, it, vi, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import { setJwtVerifierForTesting } from "../src/middleware/auth.middleware.js";
import { User } from "../src/models/User.js";
import { Service } from "../src/models/Service.js";
import { Appointment } from "../src/models/Appointment.js";
import { Transaction } from "../src/models/Transaction.js";
import { processStripeWebhookEvent } from "../src/controllers/payment.controller.js";
import type Stripe from "stripe";

const customerId = new mongoose.Types.ObjectId();
const adminId = new mongoose.Types.ObjectId();
const blockedId = new mongoose.Types.ObjectId();
const serviceId = new mongoose.Types.ObjectId();
const appointmentId = new mongoose.Types.ObjectId();

const mockUsers = new Map([
  [
    customerId.toString(),
    {
      _id: customerId,
      name: "Claire Customer",
      email: "claire@example.com",
      image: "",
      role: "customer",
      isBlocked: false,
      phone: "+15550001111",
    },
  ],
  [
    adminId.toString(),
    {
      _id: adminId,
      name: "Ava Admin",
      email: "admin@salonbook.com",
      image: "",
      role: "admin",
      isBlocked: false,
      phone: "",
    },
  ],
  [
    blockedId.toString(),
    {
      _id: blockedId,
      name: "Blocked User",
      email: "blocked@example.com",
      image: "",
      role: "customer",
      isBlocked: true,
      phone: "",
    },
  ],
]);

describe("SalonBook Server Security, Role Guards & Stripe Webhook", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setJwtVerifierForTesting(async (token) => {
      if (token === "valid-customer-token") return { sub: customerId.toString() };
      if (token === "valid-admin-token") return { sub: adminId.toString() };
      if (token === "blocked-user-token") return { sub: blockedId.toString() };
      throw new Error("Invalid signature");
    });

    vi.spyOn(User, "findById").mockImplementation(((id: string) => ({
      lean: async () => mockUsers.get(id.toString()) || null,
      select: () => ({
        lean: async () => mockUsers.get(id.toString()) || null,
      }),
    })) as never);
  });

  it("returns 200 on health check", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("rejects protected endpoints without Authorization header (401)", async () => {
    const res = await request(app).get("/api/appointments/my");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("MISSING_TOKEN");
  });

  it("rejects invalid JWT tokens (401)", async () => {
    const res = await request(app)
      .get("/api/appointments/my")
      .set("Authorization", "Bearer bad-token");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_TOKEN");
  });

  it("blocks users with isBlocked=true from protected endpoints (403)", async () => {
    const res = await request(app)
      .get("/api/appointments/my")
      .set("Authorization", "Bearer blocked-user-token");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_BLOCKED");
  });

  it("prevents customers from accessing admin routes (403)", async () => {
    const res = await request(app)
      .get("/api/dashboard/admin")
      .set("Authorization", "Bearer valid-customer-token");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("INSUFFICIENT_ROLE");
  });

  it("prevents admins from submitting customer appointment requests (403)", async () => {
    const res = await request(app)
      .post("/api/appointments")
      .set("Authorization", "Bearer valid-admin-token")
      .send({
        serviceId: serviceId.toString(),
        appointmentDate: "2099-12-20",
        timeSlot: "10:30 AM",
      });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("INSUFFICIENT_ROLE");
  });

  it("prevents users from modifying role or isBlocked via profile update (403)", async () => {
    const res = await request(app)
      .patch("/api/users/me")
      .set("Authorization", "Bearer valid-customer-token")
      .send({ name: "Hacker", role: "admin" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN_PROFILE_FIELD");
  });

  it("prevents booking inactive services (400)", async () => {
    vi.spyOn(Service, "findById").mockReturnValueOnce({
      lean: async () => ({
        _id: serviceId,
        serviceName: "Paused Facial",
        price: 100,
        status: "inactive",
      }),
    } as never);

    const res = await request(app)
      .post("/api/appointments")
      .set("Authorization", "Bearer valid-customer-token")
      .send({
        serviceId: serviceId.toString(),
        appointmentDate: "2099-12-20",
        timeSlot: "10:30 AM",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("SERVICE_INACTIVE");
  });

  it("prevents duplicate active appointments on the same date and time slot (409)", async () => {
    vi.spyOn(Service, "findById").mockReturnValueOnce({
      lean: async () => ({
        _id: serviceId,
        serviceName: "Signature Cut",
        price: 85,
        status: "active",
      }),
    } as never);

    vi.spyOn(Appointment, "findOne").mockReturnValueOnce({
      lean: async () => ({ _id: appointmentId, status: "pending" }),
    } as never);

    const res = await request(app)
      .post("/api/appointments")
      .set("Authorization", "Bearer valid-customer-token")
      .send({
        serviceId: serviceId.toString(),
        appointmentDate: "2099-12-20",
        timeSlot: "10:30 AM",
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("SLOT_ALREADY_BOOKED");
  });

  it("requires Stripe-Signature header on webhook endpoint (400)", async () => {
    const res = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ type: "checkout.session.completed" }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("MISSING_STRIPE_SIGNATURE");
  });

  it("updates Transaction & Appointment paymentStatus to paid ONLY on verified completed Stripe event", async () => {
    const txSpy = vi.spyOn(Transaction, "findOneAndUpdate").mockResolvedValueOnce({} as never);
    const apptSpy = vi.spyOn(Appointment, "findOneAndUpdate").mockResolvedValueOnce({} as never);

    const event = {
      id: "evt_test_123",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_abc123",
          payment_status: "paid",
          amount_total: 8500,
          currency: "usd",
          metadata: {
            appointmentId: appointmentId.toString(),
            customerId: customerId.toString(),
          },
        },
      },
    } as unknown as Stripe.Event;

    await processStripeWebhookEvent(event);

    expect(txSpy).toHaveBeenCalledWith(
      { stripeSessionId: "cs_test_abc123" },
      expect.objectContaining({
        $set: expect.objectContaining({
          amount: 85,
          currency: "usd",
          status: "paid",
        }),
      }),
      { upsert: true, new: true }
    );
    expect(apptSpy).toHaveBeenCalledWith(
      {
        _id: appointmentId,
        customerId,
      },
      { $set: { paymentStatus: "paid" } }
    );
  });

  it("logs failed transaction without marking appointment paid on expired Stripe session", async () => {
    const txSpy = vi.spyOn(Transaction, "findOneAndUpdate").mockResolvedValueOnce({} as never);
    const apptSpy = vi.spyOn(Appointment, "findOneAndUpdate").mockResolvedValueOnce({} as never);

    const event = {
      id: "evt_test_expired",
      type: "checkout.session.expired",
      data: {
        object: {
          id: "cs_test_expired_1",
          payment_status: "unpaid",
          amount_total: 8500,
          currency: "usd",
          metadata: {
            appointmentId: appointmentId.toString(),
            customerId: customerId.toString(),
          },
        },
      },
    } as unknown as Stripe.Event;

    await processStripeWebhookEvent(event);

    expect(txSpy).toHaveBeenCalledWith(
      { stripeSessionId: "cs_test_expired_1" },
      expect.objectContaining({
        $setOnInsert: expect.objectContaining({
          status: "failed",
        }),
      }),
      { upsert: true, new: true }
    );
    expect(apptSpy).not.toHaveBeenCalled();
  });
});
