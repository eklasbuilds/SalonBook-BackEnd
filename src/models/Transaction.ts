import mongoose, { Schema, type Document } from "mongoose";

export type TransactionStatus = "paid" | "failed";

export interface ITransaction extends Document {
  _id: mongoose.Types.ObjectId;
  appointmentId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  amount: number;
  currency: string;
  stripeSessionId: string;
  status: TransactionStatus;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      required: [true, "Appointment ID is required"],
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Customer ID is required"],
      index: true,
    },
    amount: {
      type: Number,
      required: [true, "Payment amount is required"],
      min: [0, "Amount cannot be negative"],
    },
    currency: {
      type: String,
      required: [true, "Currency is required"],
      lowercase: true,
      trim: true,
      default: "usd",
    },
    stripeSessionId: {
      type: String,
      required: [true, "Stripe Checkout Session ID is required"],
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["paid", "failed"],
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "transactions",
  }
);

export const Transaction =
  mongoose.models.Transaction ||
  mongoose.model<ITransaction>("Transaction", transactionSchema);
