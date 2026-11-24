import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { AppError, BadRequestError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

interface ImgbbResponse {
  success?: boolean;
  data?: {
    url?: string;
    display_url?: string;
    delete_url?: string;
  };
  error?: {
    message?: string;
  };
}

export const uploadImageToImgbb = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new BadRequestError("Please select an image file to upload", "MISSING_FILE");
  }

  if (!env.IMGBB_API_KEY) {
    throw new AppError(
      "ImgBB API key is not configured on the server",
      500,
      "IMGBB_NOT_CONFIGURED"
    );
  }

  const base64Image = req.file.buffer.toString("base64");
  const formData = new FormData();
  formData.append("key", env.IMGBB_API_KEY);
  formData.append("image", base64Image);

  const response = await fetch("https://api.imgbb.com/1/upload", {
    method: "POST",
    body: formData,
  });

  const payload = (await response.json()) as ImgbbResponse;

  if (!response.ok || !payload.success || !payload.data) {
    throw new AppError(
      payload.error?.message || "Failed to upload image to ImgBB",
      502,
      "IMGBB_UPLOAD_FAILED"
    );
  }

  const imageUrl = payload.data.display_url || payload.data.url;
  if (!imageUrl) {
    throw new AppError("ImgBB did not return a valid image URL", 502, "IMGBB_UPLOAD_FAILED");
  }

  res.status(201).json({
    success: true,
    message: "Image uploaded successfully",
    data: {
      url: imageUrl,
    },
  });
});
