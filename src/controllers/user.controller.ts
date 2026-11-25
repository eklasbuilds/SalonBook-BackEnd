import type { Request, Response } from "express";
import { z } from "zod";
import { Appointment } from "../models/Appointment.js";
import { User } from "../models/User.js";
import { BadRequestError, ForbiddenError, NotFoundError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Full name must be at least 2 characters").max(80).optional(),
    image: z
      .string()
      .trim()
      .refine(
        (val) => val === "" || /^https?:\/\/.+/.test(val),
        "Profile image must be a valid HTTP/HTTPS URL"
      )
      .optional(),
    phone: z.string().trim().max(30, "Phone number is too long").optional(),
  })
  .strict();

const blockUserSchema = z.object({
  isBlocked: z.boolean(),
});

export const getMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findById(req.user!.id)
    .select("name email image role isBlocked phone createdAt updatedAt")
    .lean();

  if (!user) {
    throw new NotFoundError("User profile not found", "USER_NOT_FOUND");
  }

  res.json({
    success: true,
    data: user,
  });
});

export const updateMyProfile = asyncHandler(async (req: Request, res: Response) => {
  if ("role" in req.body || "isBlocked" in req.body || "email" in req.body) {
    throw new ForbiddenError(
      "You cannot modify role, blocked status, or email through profile updates",
      "FORBIDDEN_PROFILE_FIELD"
    );
  }

  const parsed = updateProfileSchema.parse(req.body);
  const updated = await User.findByIdAndUpdate(
    req.user!.id,
    { $set: parsed },
    { new: true, runValidators: true }
  )
    .select("name email image role isBlocked phone createdAt updatedAt")
    .lean();

  if (!updated) {
    throw new NotFoundError("User profile not found", "USER_NOT_FOUND");
  }

  res.json({
    success: true,
    message: "Profile updated successfully",
    data: updated,
  });
});

export const getAllCustomers = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = { role: "customer" };

  if (typeof req.query.search === "string" && req.query.search.trim()) {
    const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
    ];
  }

  const customers = await User.find(filter)
    .select("name email image role isBlocked phone createdAt updatedAt")
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    success: true,
    data: customers,
    meta: { total: customers.length },
  });
});

export const getCustomerDetailsByAdmin = asyncHandler(async (req: Request, res: Response) => {
  const customer = await User.findOne({ _id: req.params.id, role: "customer" })
    .select("name email image role isBlocked phone createdAt updatedAt")
    .lean();

  if (!customer) {
    throw new NotFoundError("Customer not found", "USER_NOT_FOUND");
  }

  const [totalAppointments, confirmedAppointments, paidAppointments] = await Promise.all([
    Appointment.countDocuments({ customerId: customer._id }),
    Appointment.countDocuments({ customerId: customer._id, status: "confirmed" }),
    Appointment.countDocuments({ customerId: customer._id, paymentStatus: "paid" }),
  ]);

  res.json({
    success: true,
    data: {
      user: customer,
      stats: {
        totalAppointments,
        confirmedAppointments,
        paidAppointments,
      },
    },
  });
});

export const setUserBlockStatus = asyncHandler(async (req: Request, res: Response) => {
  const { isBlocked } = blockUserSchema.parse(req.body);

  if (req.params.id === req.user!.id) {
    throw new BadRequestError("Admins cannot block their own account", "CANNOT_BLOCK_SELF");
  }

  const targetUser = await User.findById(req.params.id);
  if (!targetUser) {
    throw new NotFoundError("User not found", "USER_NOT_FOUND");
  }

  if (targetUser.role === "admin") {
    throw new ForbiddenError("Admin accounts cannot be blocked here", "CANNOT_BLOCK_ADMIN");
  }

  targetUser.isBlocked = isBlocked;
  await targetUser.save();

  res.json({
    success: true,
    message: `Customer ${isBlocked ? "blocked" : "unblocked"} successfully`,
    data: {
      _id: targetUser._id,
      name: targetUser.name,
      email: targetUser.email,
      image: targetUser.image,
      role: targetUser.role,
      isBlocked: targetUser.isBlocked,
      phone: targetUser.phone,
    },
  });
});
