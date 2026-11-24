import { Router } from "express";
import {
  createCheckoutSession,
  getPaymentSessionStatus,
} from "../controllers/payment.controller.js";
import { requireCustomer, verifyJWT } from "../middleware/auth.middleware.js";

const router = Router();

router.post("/create-checkout-session", verifyJWT, requireCustomer, createCheckoutSession);
router.get("/session-status", verifyJWT, requireCustomer, getPaymentSessionStatus);

export default router;
