import type { Request, Response } from "express";
import { Appointment } from "../models/Appointment.js";
import { Service } from "../models/Service.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const getCustomerDashboard = asyncHandler(async (req: Request, res: Response) => {
  const customerId = req.user!.id;

  const [
    totalAppointments,
    pendingAppointments,
    confirmedAppointments,
    cancelledAppointments,
    recentAppointments,
  ] = await Promise.all([
    Appointment.countDocuments({ customerId }),
    Appointment.countDocuments({ customerId, status: "pending" }),
    Appointment.countDocuments({ customerId, status: "confirmed" }),
    Appointment.countDocuments({ customerId, status: "cancelled" }),
    Appointment.find({ customerId })
      .populate("serviceId", "serviceName category image duration price")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  res.json({
    success: true,
    data: {
      stats: {
        totalAppointments,
        pendingAppointments,
        confirmedAppointments,
        cancelledAppointments,
      },
      recentAppointments,
    },
  });
});

export const getAdminDashboard = asyncHandler(async (_req: Request, res: Response) => {
  const [
    totalCustomers,
    totalActiveServices,
    totalAppointments,
    pendingAppointments,
    confirmedAppointments,
    totalSuccessfulPayments,
    revenueAgg,
    recentAppointments,
  ] = await Promise.all([
    User.countDocuments({ role: "customer" }),
    Service.countDocuments({ status: "active" }),
    Appointment.countDocuments({}),
    Appointment.countDocuments({ status: "pending" }),
    Appointment.countDocuments({ status: "confirmed" }),
    Transaction.countDocuments({ status: "paid" }),
    Transaction.aggregate([
      { $match: { status: "paid" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
    ]),
    Appointment.find({})
      .populate("customerId", "name email image")
      .populate("serviceId", "serviceName category price")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const totalRevenue = revenueAgg[0]?.totalRevenue || 0;

  res.json({
    success: true,
    data: {
      stats: {
        totalCustomers,
        totalActiveServices,
        totalAppointments,
        pendingAppointments,
        confirmedAppointments,
        totalSuccessfulPayments,
        totalRevenue,
      },
      recentAppointments,
    },
  });
});

export const getAdminTransactions = asyncHandler(async (_req: Request, res: Response) => {
  const transactions = await Transaction.find({})
    .populate("customerId", "name email image")
    .populate({
      path: "appointmentId",
      select: "appointmentDate timeSlot status paymentStatus serviceId",
      populate: {
        path: "serviceId",
        select: "serviceName category",
      },
    })
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    success: true,
    data: transactions,
    meta: { total: transactions.length },
  });
});
