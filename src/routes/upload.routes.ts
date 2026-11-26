import { Router } from "express";
import multer from "multer";
import { handleImageUpload } from "../controllers/upload.controller.js";
import { requireAdmin, verifyJWT } from "../middleware/auth.middleware.js";
import { BadRequestError } from "../utils/AppError.js";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(
        new BadRequestError(
          "Only JPEG, PNG, WEBP, and GIF images are allowed",
          "INVALID_FILE_TYPE"
        )
      );
      return;
    }
    cb(null, true);
  },
});

const router = Router();

// Profile upload available for sign-up and authenticated profile editing
router.post("/profile-image", upload.single("image"), handleImageUpload("profiles"));

// Service image upload strictly restricted to Admin
router.post(
  "/service-image",
  verifyJWT,
  requireAdmin,
  upload.single("image"),
  handleImageUpload("services")
);

export default router;
