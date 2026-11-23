import mongoose, { Schema, type Document } from "mongoose";
import { SALON_CATEGORIES } from "../constants/salon.js";

export type ServiceStatus = "active" | "inactive";

export interface IService extends Document {
  _id: mongoose.Types.ObjectId;
  serviceName: string;
  category: string;
  description: string;
  price: number;
  duration: number;
  image: string;
  status: ServiceStatus;
  createdAt: Date;
  updatedAt: Date;
}

const serviceSchema = new Schema<IService>(
  {
    serviceName: {
      type: String,
      required: [true, "Service name is required"],
      trim: true,
      minlength: [2, "Service name must be at least 2 characters"],
      maxlength: [120, "Service name cannot exceed 120 characters"],
    },
    category: {
      type: String,
      required: [true, "Service category is required"],
      enum: {
        values: [...SALON_CATEGORIES],
        message: "Invalid service category",
      },
      index: true,
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
      minlength: [10, "Description must be at least 10 characters"],
      maxlength: [2000, "Description cannot exceed 2000 characters"],
    },
    price: {
      type: Number,
      required: [true, "Price is required"],
      validate: {
        validator: (value: number) => typeof value === "number" && value > 0,
        message: "Price must be a positive number",
      },
      index: true,
    },
    duration: {
      type: Number,
      required: [true, "Estimated duration is required"],
      validate: {
        validator: (value: number) => typeof value === "number" && value > 0,
        message: "Duration must be a positive number",
      },
    },
    image: {
      type: String,
      required: [true, "Service image is required"],
      trim: true,
    },
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "services",
  }
);

serviceSchema.index({ serviceName: "text" });

export const Service =
  mongoose.models.Service || mongoose.model<IService>("Service", serviceSchema);
