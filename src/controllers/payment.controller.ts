import type { Request, Response } from "express";
import mongoose from "mongoose";
import type Stripe from "stripe";
import { z } from "zod";
import { env } from "../config/env.js";
import { getStripeClient } from "../config/stripe.js";
import { Appointment } from "../models/Appointment.js";
import { Transaction } from "../models/Transaction.js";
import { AppError, BadRequestError, NotFoundError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const checkoutSchema = z.object({
  appointmentId: z.string().refine((val) => mongoose.isValidObjectId(val), {
    message: "Invalid appointment ID",
  }),
});

export const createCheckoutSession = asyncHandler(async (req: Request, res: Response) => {
  const { appointmentId } = checkoutSchema.parse(req.body);

  const appointment = await Appointment.findOne({
    _id: appointmentId,
    customerId: req.user!.id,
  }).populate("serviceId", "serviceName category image");

  if (!appointment) {
    throw new NotFoundError("Appointment not found", "APPOINTMENT_NOT_FOUND");
  }

  if (appointment.status !== "confirmed") {
    throw new BadRequestError(
      `Only confirmed appointments can be paid for (current status: ${appointment.status})`,
      "APPOINTMENT_NOT_CONFIRMED"
    );
  }

  if (appointment.paymentStatus === "paid") {
    throw new BadRequestError("This appointment has already been paid", "ALREADY_PAID");
  }

  const stripe = getStripeClient();
  const populatedService = appointment.serviceId as unknown as {
    _id?: mongoose.Types.ObjectId;
    serviceName?: string;
    category?: string;
    image?: string;
  };
  const serviceName = populatedService?.serviceName || "SalonBook Service";
  const unitAmountCents = Math.round(appointment.servicePrice * 100);

  if (unitAmountCents < 50) {
    throw new BadRequestError("Minimum Stripe checkout amount is $0.50", "INVALID_AMOUNT");
  }

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: req.user!.email,
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: {
            name: serviceName,
            description: `Appointment on ${appointment.appointmentDate} at ${appointment.timeSlot}`,
            images: populatedService?.image ? [populatedService.image] : undefined,
          },
          unit_amount: unitAmountCents,
        },
        quantity: 1,
      },
    ],
    metadata: {
      appointmentId: appointment._id.toString(),
      customerId: req.user!.id,
      serviceId: populatedService?._id?.toString() || "",
    },
    success_url: `${env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.CLIENT_URL}/payment/cancel?appointment_id=${appointment._id.toString()}`,
  });

  res.status(201).json({
    success: true,
    data: {
      sessionId: session.id,
      url: session.url,
    },
  });
});

export async function processStripeWebhookEvent(event: Stripe.Event): Promise<void> {
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const appointmentId = session.metadata?.appointmentId;
    const customerId = session.metadata?.customerId;

    if (!appointmentId || !customerId) {
      return;
    }

    if (session.payment_status !== "paid") {
      return;
    }

    const amount = typeof session.amount_total === "number" ? session.amount_total / 100 : 0;
    const currency = (session.currency || "usd").toLowerCase();

    await Transaction.findOneAndUpdate(
      { stripeSessionId: session.id },
      {
        $set: {
          appointmentId: new mongoose.Types.ObjectId(appointmentId),
          customerId: new mongoose.Types.ObjectId(customerId),
          amount,
          currency,
          stripeSessionId: session.id,
          status: "paid",
        },
      },
      { upsert: true, new: true }
    );

    await Appointment.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(appointmentId),
        customerId: new mongoose.Types.ObjectId(customerId),
      },
      {
        $set: { paymentStatus: "paid" },
      }
    );
    return;
  }

  if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const appointmentId = session.metadata?.appointmentId;
    const customerId = session.metadata?.customerId;

    if (!appointmentId || !customerId) {
      return;
    }

    const amount = typeof session.amount_total === "number" ? session.amount_total / 100 : 0;
    const currency = (session.currency || "usd").toLowerCase();

    await Transaction.findOneAndUpdate(
      { stripeSessionId: session.id },
      {
        $setOnInsert: {
          appointmentId: new mongoose.Types.ObjectId(appointmentId),
          customerId: new mongoose.Types.ObjectId(customerId),
          amount,
          currency,
          stripeSessionId: session.id,
          status: "failed",
        },
      },
      { upsert: true, new: true }
    );
  }
}

export const handleStripeWebhook = asyncHandler(async (req: Request, res: Response) => {
  const signature = req.headers["stripe-signature"];
  if (!signature || typeof signature !== "string") {
    throw new BadRequestError("Missing Stripe signature header", "MISSING_STRIPE_SIGNATURE");
  }

  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError(
      "Stripe webhook secret is not configured",
      500,
      "STRIPE_WEBHOOK_NOT_CONFIGURED"
    );
  }

  const stripe = getStripeClient();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(req.body, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Invalid Stripe webhook signature";
    throw new BadRequestError(`Webhook signature verification failed: ${reason}`, "INVALID_WEBHOOK_SIGNATURE");
  }

  await processStripeWebhookEvent(event);

  res.status(200).json({ received: true });
});

// Read-only status endpoint: NEVER mutates appointment paymentStatus (only verified webhook does)
export const getPaymentSessionStatus = asyncHandler(async (req: Request, res: Response) => {
  const sessionId = typeof req.query.session_id === "string" ? req.query.session_id.trim() : "";
  if (!sessionId) {
    throw new BadRequestError("session_id query parameter is required", "MISSING_SESSION_ID");
  }

  const transaction = await Transaction.findOne({
    stripeSessionId: sessionId,
    customerId: req.user!.id,
  })
    .populate({
      path: "appointmentId",
      populate: { path: "serviceId", select: "serviceName category image duration" },
    })
    .lean();

  res.json({
    success: true,
    data: {
      verified: Boolean(transaction && transaction.status === "paid"),
      status: transaction?.status || "pending_webhook",
      transaction: transaction || null,
    },
  });
});
