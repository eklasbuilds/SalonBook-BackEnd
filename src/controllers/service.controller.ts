import type { Request, Response } from "express";
import { z } from "zod";
import { SALON_CATEGORIES } from "../constants/salon.js";
import { Service } from "../models/Service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { NotFoundError } from "../utils/AppError.js";

const createServiceSchema = z.object({
  serviceName: z.string().trim().min(2, "Service name must be at least 2 characters").max(120),
  category: z.enum(SALON_CATEGORIES, {
    error: "Please select a valid salon category",
  }),
  description: z.string().trim().min(10, "Description must be at least 10 characters").max(2000),
  price: z.coerce.number().positive("Price must be a positive number"),
  duration: z.coerce
    .number()
    .int("Duration must be a whole number of minutes")
    .positive("Duration must be a positive number"),
  image: z.string().trim().url("A valid uploaded service image URL is required"),
  status: z.enum(["active", "inactive"]).default("active"),
});

const updateServiceSchema = createServiceSchema.partial();

const statusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

function buildServiceQueryAndSort(query: Request["query"], forceActiveOnly: boolean) {
  const filter: Record<string, unknown> = {};

  if (forceActiveOnly) {
    filter.status = "active";
  } else if (query.status === "active" || query.status === "inactive") {
    filter.status = query.status;
  }

  if (typeof query.category === "string" && query.category.trim() && query.category !== "all") {
    filter.category = query.category.trim();
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.serviceName = { $regex: escaped, $options: "i" };
  }

  let sortOption: Record<string, 1 | -1> = { createdAt: -1 };
  if (query.sort === "price_asc") {
    sortOption = { price: 1, createdAt: -1 };
  } else if (query.sort === "price_desc") {
    sortOption = { price: -1, createdAt: -1 };
  }

  const limitRaw = typeof query.limit === "string" ? Number(query.limit) : 0;
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100) : 0;

  return { filter, sortOption, limit };
}

export const getPublicServices = asyncHandler(async (req: Request, res: Response) => {
  const { filter, sortOption, limit } = buildServiceQueryAndSort(req.query, true);

  let dbQuery = Service.find(filter).sort(sortOption);
  if (limit > 0) {
    dbQuery = dbQuery.limit(limit);
  }

  const services = await dbQuery.lean();

  res.json({
    success: true,
    data: services,
    meta: { total: services.length },
  });
});

export const getAdminServices = asyncHandler(async (req: Request, res: Response) => {
  const { filter, sortOption } = buildServiceQueryAndSort(req.query, false);
  const services = await Service.find(filter).sort(sortOption).lean();

  res.json({
    success: true,
    data: services,
    meta: { total: services.length },
  });
});

export const getServiceById = asyncHandler(async (req: Request, res: Response) => {
  const service = await Service.findById(req.params.id).lean();
  if (!service) {
    throw new NotFoundError("Salon service not found", "SERVICE_NOT_FOUND");
  }

  res.json({
    success: true,
    data: service,
  });
});

export const createService = asyncHandler(async (req: Request, res: Response) => {
  const parsed = createServiceSchema.parse(req.body);
  const service = await Service.create(parsed);

  res.status(201).json({
    success: true,
    message: "Salon service created successfully",
    data: service,
  });
});

export const updateService = asyncHandler(async (req: Request, res: Response) => {
  const parsed = updateServiceSchema.parse(req.body);

  const updated = await Service.findByIdAndUpdate(
    req.params.id,
    { $set: parsed },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new NotFoundError("Salon service not found", "SERVICE_NOT_FOUND");
  }

  res.json({
    success: true,
    message: "Salon service updated successfully",
    data: updated,
  });
});

export const toggleServiceStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status } = statusSchema.parse(req.body);

  const updated = await Service.findByIdAndUpdate(
    req.params.id,
    { $set: { status } },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new NotFoundError("Salon service not found", "SERVICE_NOT_FOUND");
  }

  res.json({
    success: true,
    message: `Service ${status === "active" ? "activated" : "deactivated"} successfully`,
    data: updated,
  });
});

export const deleteService = asyncHandler(async (req: Request, res: Response) => {
  const deleted = await Service.findByIdAndDelete(req.params.id).lean();
  if (!deleted) {
    throw new NotFoundError("Salon service not found", "SERVICE_NOT_FOUND");
  }

  res.json({
    success: true,
    message: "Salon service deleted successfully",
    data: { id: deleted._id },
  });
});
