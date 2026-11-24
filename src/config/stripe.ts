import Stripe from "stripe";
import { env } from "./env.js";
import { AppError } from "../utils/AppError.js";

let stripeInstance: Stripe | null = null;

export function getStripeClient(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError("Stripe secret key is not configured", 500, "STRIPE_NOT_CONFIGURED");
  }
  if (!stripeInstance) {
    stripeInstance = new Stripe(env.STRIPE_SECRET_KEY);
  }
  return stripeInstance;
}
