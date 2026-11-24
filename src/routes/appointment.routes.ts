import { Router } from "express";
import {
  cancelMyAppointment,
  createAppointment,
  getAllAppointments,
  getMyAppointmentById,
  getMyAppointments,
  getSlotAvailability,
  updateAppointmentStatusByAdmin,
} from "../controllers/appointment.controller.js";
import { requireAdmin, requireCustomer, verifyJWT } from "../middleware/auth.middleware.js";

const router = Router();

// Slot availability lookup
router.get("/availability", getSlotAvailability);

// Customer routes
router.post("/", verifyJWT, requireCustomer, createAppointment);
router.get("/my", verifyJWT, requireCustomer, getMyAppointments);
router.get("/my/:id", verifyJWT, requireCustomer, getMyAppointmentById);
router.patch("/:id/cancel", verifyJWT, requireCustomer, cancelMyAppointment);

// Admin routes
router.get("/", verifyJWT, requireAdmin, getAllAppointments);
router.patch("/:id/status", verifyJWT, requireAdmin, updateAppointmentStatusByAdmin);

export default router;
