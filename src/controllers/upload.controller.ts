import crypto from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { AppError, BadRequestError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

interface ImgbbResponse {
  success?: boolean;
  data?: {
    url?: string;
    display_url?: string;
  };
  error?: {
    message?: string;
  };
}

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function hasS3StorageConfig(): boolean {
  return Boolean(
    env.AWS_ENDPOINT_URL_S3 && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
  );
}

async function uploadToS3Storage(file: Express.Multer.File, folder: string): Promise<string> {
  const ext = MIME_TO_EXT[file.mimetype] || "jpg";
  const key = `${folder}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const bucket = env.S3_BUCKET;

  const s3 = new S3Client({
    region: env.AWS_REGION,
    endpoint: env.AWS_ENDPOINT_URL_S3,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
  });

  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return `${env.AWS_ENDPOINT_URL_S3}/${bucket}/${key}`;
}

async function uploadToImgbb(file: Express.Multer.File): Promise<string> {
  const base64Image = file.buffer.toString("base64");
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
      "IMAGE_UPLOAD_FAILED"
    );
  }

  const imageUrl = payload.data.display_url || payload.data.url;
  if (!imageUrl) {
    throw new AppError("ImgBB did not return a valid image URL", 502, "IMAGE_UPLOAD_FAILED");
  }
  return imageUrl;
}

export const handleImageUpload =
  (folder: "profiles" | "services") =>
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) {
      throw new BadRequestError("Please select an image file to upload", "MISSING_FILE");
    }

    let url: string;
    if (hasS3StorageConfig()) {
      url = await uploadToS3Storage(req.file, folder);
    } else if (env.IMGBB_API_KEY) {
      url = await uploadToImgbb(req.file);
    } else {
      throw new AppError(
        "Image storage is not configured on the server",
        500,
        "STORAGE_NOT_CONFIGURED"
      );
    }

    res.status(201).json({
      success: true,
      message: "Image uploaded successfully",
      data: { url },
    });
  });
