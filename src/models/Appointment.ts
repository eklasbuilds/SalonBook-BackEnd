import mongoose, { Schema, type Document } from "mongoose";
import { TIME_SLOTS } from "../constants/salon.js";

export type AppointmentStatus = "pending" | "confirmed" | "cancelled";
export type PaymentStatus = "unpaid" | "paid";

export interface IAppointment extends Document {
  _id: mongoose.Types.ObjectId;
  serviceId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  appointmentDate: string;
  timeSlot: string;
  message?: string;
  servicePrice: number;
  paymentStatus: PaymentStatus;
  status: AppointmentStatus;
  createdAt: Date;
  updatedAt: Date;
}

const appointmentSchema = new Schema<IAppointment>(
  {
    serviceId: {
      type: Schema.Types.ObjectId,
      ref: "Service",
      required: [true, "Service ID is required"],
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Customer ID is required"],
      index: true,
    },
    appointmentDate: {
      type: String,
      required: [true, "Appointment date is required"],
      match: [/^\d{4}-\d{2}-\d{2}$/, "Appointment date must use YYYY-MM-DD format"],
      index: true,
    },
    timeSlot: {
      type: String,
      required: [true, "Time slot is required"],
      enum: {
        values: [...TIME_SLOTS],
        message: "Invalid time slot selected",
      },
    },
    message: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Additional message cannot exceed 500 characters"],
    },
    servicePrice: {
      type: Number,
      required: [true, "Service price is required"],
      min: [0.01, "Service price must be positive"],
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid"],
      default: "unpaid",
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending",
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "appointments",
  }
);

// Prevent duplicate active appointments for the same date and time slot atomically
appointmentSchema.index(
  { appointmentDate: 1, timeSlot: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["pending", "confirmed"] } },
  }
);

export const Appointment =
  mongoose.models.Appointment ||
  mongoose.model<IAppointment>("Appointment", appointmentSchema);
