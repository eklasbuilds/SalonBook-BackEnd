import { Router } from "express";
import {
  getAllCustomers,
  getCustomerDetailsByAdmin,
  getMyProfile,
  setUserBlockStatus,
  updateMyProfile,
} from "../controllers/user.controller.js";
import { requireAdmin, verifyJWT } from "../middleware/auth.middleware.js";

const router = Router();

// Authenticated self profile routes
router.get("/me", verifyJWT, getMyProfile);
router.patch("/me", verifyJWT, updateMyProfile);

// Admin customer management routes
router.get("/", verifyJWT, requireAdmin, getAllCustomers);
router.get("/:id", verifyJWT, requireAdmin, getCustomerDetailsByAdmin);
router.patch("/:id/block", verifyJWT, requireAdmin, setUserBlockStatus);

export default router;
