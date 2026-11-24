import { Router } from "express";
import {
  createService,
  deleteService,
  getAdminServices,
  getPublicServices,
  getServiceById,
  toggleServiceStatus,
  updateService,
} from "../controllers/service.controller.js";
import { requireAdmin, verifyJWT } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/", getPublicServices);
router.get("/admin/all", verifyJWT, requireAdmin, getAdminServices);
router.get("/:id", getServiceById);

router.post("/", verifyJWT, requireAdmin, createService);
router.patch("/:id", verifyJWT, requireAdmin, updateService);
router.patch("/:id/status", verifyJWT, requireAdmin, toggleServiceStatus);
router.delete("/:id", verifyJWT, requireAdmin, deleteService);

export default router;
