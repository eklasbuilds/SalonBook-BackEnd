import type { Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { TIME_SLOTS } from "../constants/salon.js";
import { Appointment } from "../models/Appointment.js";
import { Service } from "../models/Service.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const createAppointmentSchema = z.object({
  serviceId: z.string().refine((val) => mongoose.isValidObjectId(val), {
    message: "Invalid service ID",
  }),
  appointmentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Appointment date must use YYYY-MM-DD format"),
  timeSlot: z.enum(TIME_SLOTS, {
    error: "Please select a valid predefined time slot",
  }),
  message: z.string().trim().max(500, "Message cannot exceed 500 characters").optional().default(""),
});

const adminStatusSchema = z.object({
  status: z.enum(["confirmed", "cancelled"], {
    error: "Status must be either confirmed or cancelled",
  }),
});

export const getSlotAvailability = asyncHandler(async (req: Request, res: Response) => {
  const date = typeof req.query.date === "string" ? req.query.date.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new BadRequestError("Valid date (YYYY-MM-DD) is required", "INVALID_DATE");
  }

  const activeAppointments = await Appointment.find({
    appointmentDate: date,
    status: { $in: ["pending", "confirmed"] },
  })
    .select("timeSlot -_id")
    .lean();

  const bookedSlots = activeAppointments.map((item) => item.timeSlot);
  const availableSlots = TIME_SLOTS.filter((slot) => !bookedSlots.includes(slot));

  res.json({
    success: true,
    data: {
      date,
      allSlots: [...TIME_SLOTS],
      bookedSlots,
      availableSlots,
    },
  });
});

export const createAppointment = asyncHandler(async (req: Request, res: Response) => {
  const parsed = createAppointmentSchema.parse(req.body);

  const todayStr = new Date().toISOString().slice(0, 10);
  if (parsed.appointmentDate < todayStr) {
    throw new BadRequestError("Appointment date cannot be in the past", "PAST_DATE");
  }

  const service = await Service.findById(parsed.serviceId).lean();
  if (!service) {
    throw new NotFoundError("Selected salon service was not found", "SERVICE_NOT_FOUND");
  }

  if (service.status !== "active") {
    throw new BadRequestError(
      "This salon service is currently inactive and cannot be booked",
      "SERVICE_INACTIVE"
    );
  }

  const existingSlot = await Appointment.findOne({
    appointmentDate: parsed.appointmentDate,
    timeSlot: parsed.timeSlot,
    status: { $in: ["pending", "confirmed"] },
  }).lean();

  if (existingSlot) {
    throw new ConflictError(
      "An active appointment already exists for this date and time slot. Please pick another time.",
      "SLOT_ALREADY_BOOKED"
    );
  }

  const appointment = await Appointment.create({
    serviceId: service._id,
    customerId: req.user!.id,
    appointmentDate: parsed.appointmentDate,
    timeSlot: parsed.timeSlot,
    message: parsed.message,
    servicePrice: service.price,
    paymentStatus: "unpaid",
    status: "pending",
  });

  const populated = await Appointment.findById(appointment._id)
    .populate("serviceId", "serviceName category image duration price status")
    .lean();

  res.status(201).json({
    success: true,
    message: "Appointment request submitted successfully",
    data: populated,
  });
});

export const getMyAppointments = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = { customerId: req.user!.id };
  if (
    typeof req.query.status === "string" &&
    ["pending", "confirmed", "cancelled"].includes(req.query.status)
  ) {
    filter.status = req.query.status;
  }

  const appointments = await Appointment.find(filter)
    .populate("serviceId", "serviceName category image duration price status")
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    success: true,
    data: appointments,
    meta: { total: appointments.length },
  });
});

export const getMyAppointmentById = asyncHandler(async (req: Request, res: Response) => {
  const appointment = await Appointment.findOne({
    _id: req.params.id,
    customerId: req.user!.id,
  })
    .populate("serviceId", "serviceName category image duration price status")
    .lean();

  if (!appointment) {
    throw new NotFoundError("Appointment not found", "APPOINTMENT_NOT_FOUND");
  }

  res.json({
    success: true,
    data: appointment,
  });
});

export const cancelMyAppointment = asyncHandler(async (req: Request, res: Response) => {
  const appointment = await Appointment.findOne({
    _id: req.params.id,
    customerId: req.user!.id,
  });

  if (!appointment) {
    throw new NotFoundError("Appointment not found", "APPOINTMENT_NOT_FOUND");
  }

  if (appointment.status !== "pending") {
    throw new BadRequestError(
      `Only pending appointments can be cancelled (current status: ${appointment.status})`,
      "INVALID_APPOINTMENT_TRANSITION"
    );
  }

  appointment.status = "cancelled";
  await appointment.save();

  const populated = await Appointment.findById(appointment._id)
    .populate("serviceId", "serviceName category image duration price status")
    .lean();

  res.json({
    success: true,
    message: "Appointment request cancelled successfully",
    data: populated,
  });
});

export const getAllAppointments = asyncHandler(async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = {};
  if (
    typeof req.query.status === "string" &&
    ["pending", "confirmed", "cancelled"].includes(req.query.status)
  ) {
    filter.status = req.query.status;
  }

  const appointments = await Appointment.find(filter)
    .populate("customerId", "name email image phone isBlocked")
    .populate("serviceId", "serviceName category image duration price status")
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    success: true,
    data: appointments,
    meta: { total: appointments.length },
  });
});

export const updateAppointmentStatusByAdmin = asyncHandler(
  async (req: Request, res: Response) => {
    const { status } = adminStatusSchema.parse(req.body);
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      throw new NotFoundError("Appointment not found", "APPOINTMENT_NOT_FOUND");
    }

    if (status === "confirmed" && appointment.status !== "pending") {
      throw new BadRequestError(
        `Only pending appointments can be confirmed (current status: ${appointment.status})`,
        "INVALID_APPOINTMENT_TRANSITION"
      );
    }

    if (status === "cancelled" && appointment.status === "cancelled") {
      throw new BadRequestError(
        "This appointment is already cancelled",
        "INVALID_APPOINTMENT_TRANSITION"
      );
    }

    appointment.status = status;
    await appointment.save();

    const populated = await Appointment.findById(appointment._id)
      .populate("customerId", "name email image phone isBlocked")
      .populate("serviceId", "serviceName category image duration price status")
      .lean();

    res.json({
      success: true,
      message: `Appointment ${status} successfully`,
      data: populated,
    });
  }
);
