import { Router } from "express";
import {
  getAdminDashboard,
  getAdminTransactions,
  getCustomerDashboard,
} from "../controllers/dashboard.controller.js";
import { requireAdmin, requireCustomer, verifyJWT } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/customer", verifyJWT, requireCustomer, getCustomerDashboard);
router.get("/admin", verifyJWT, requireAdmin, getAdminDashboard);
router.get("/transactions", verifyJWT, requireAdmin, getAdminTransactions);

export default router;
