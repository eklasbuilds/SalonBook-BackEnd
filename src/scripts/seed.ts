import { hashPassword } from "better-auth/crypto";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { env, validateRuntimeEnv } from "../config/env.js";
import { Service } from "../models/Service.js";
import { User } from "../models/User.js";

const SAMPLE_SERVICES = [
  {
    serviceName: "Signature Precision Haircut & Blowout",
    category: "Haircut & Styling",
    description:
      "Tailored dry and wet precision cut by a senior stylist, followed by a nourishing scalp ritual and our signature bouncy blowout finish.",
    price: 85,
    duration: 60,
    image: "/images/hair-styling.jpg",
    status: "active" as const,
  },
  {
    serviceName: "Dimensional Balayage & Gloss",
    category: "Hair Coloring",
    description:
      "Hand-painted sun-kissed highlights customized to your skin tone, paired with a bond-building toner gloss for luminous, low-maintenance color.",
    price: 195,
    duration: 150,
    image: "/images/hair-styling.jpg",
    status: "active" as const,
  },
  {
    serviceName: "Keratin Silk Smoothing Ritual",
    category: "Hair Treatment",
    description:
      "Deep restorative keratin infusion that tames frizz, seals split cuticles, and leaves hair mirror-smooth for up to 12 weeks.",
    price: 165,
    duration: 120,
    image: "/images/service-default.jpg",
    status: "active" as const,
  },
  {
    serviceName: "Botanical Hydra-Glow Facial",
    category: "Facial & Skincare",
    description:
      "Multi-step lymphatic facial featuring gentle enzymatic exfoliation, hyaluronic serum infusion, and LED light therapy for radiant skin.",
    price: 125,
    duration: 75,
    image: "/images/facial-skincare.jpg",
    status: "active" as const,
  },
  {
    serviceName: "Soft Glam Editorial Makeup",
    category: "Makeup",
    description:
      "Luminous complexion prep and camera-ready makeup application tailored for weddings, galas, and milestone events with individual lash accents.",
    price: 110,
    duration: 60,
    image: "/images/facial-skincare.jpg",
    status: "active" as const,
  },
  {
    serviceName: "Sculpted Gel Manicure & Hand Spa",
    category: "Manicure & Pedicure",
    description:
      "Detailed Russian cuticle care, strengthening builder gel overlay in neutral editorial shades, warm mineral soak, and shea butter massage.",
    price: 68,
    duration: 55,
    image: "/images/manicure-pedicure.jpg",
    status: "active" as const,
  },
  {
    serviceName: "Warm Basalt Stone Aromatherapy Massage",
    category: "Spa & Massage",
    description:
      "Full-body restorative massage combining heated basalt stones and warm cedarwood-bergamot botanical oils to melt deep muscular tension.",
    price: 140,
    duration: 90,
    image: "/images/spa-massage.jpg",
    status: "active" as const,
  },
  {
    serviceName: "Bridal & Luxury Pedicure Retreat",
    category: "Manicure & Pedicure",
    description:
      "Eucalyptus foot bath, gentle pumice exfoliation, hydrating paraffin wrap, callus refinement, and long-wear glossy polish finish.",
    price: 78,
    duration: 65,
    image: "/images/manicure-pedicure.jpg",
    status: "active" as const,
  },
];

async function seedAdmin() {
  const email = env.SEED_ADMIN_EMAIL.toLowerCase().trim();
  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);

  let adminUser = await User.findOne({ email });
  if (!adminUser) {
    adminUser = await User.create({
      name: env.SEED_ADMIN_NAME,
      email,
      image: "",
      role: "admin",
      isBlocked: false,
      emailVerified: true,
    });
  } else {
    adminUser.name = env.SEED_ADMIN_NAME;
    adminUser.role = "admin";
    adminUser.isBlocked = false;
    adminUser.emailVerified = true;
    await adminUser.save();
  }

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error("MongoDB native database handle not available");
  }

  const accountCollection = db.collection("account");
  await accountCollection.updateOne(
    { userId: adminUser._id, providerId: "credential" },
    {
      $set: {
        userId: adminUser._id,
        accountId: adminUser._id.toString(),
        providerId: "credential",
        password: passwordHash,
        updatedAt: new Date(),
      },
      $setOnInsert: {
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );

  console.log(`Admin account ready: ${email}`);
}

async function seedServices() {
  const existingCount = await Service.countDocuments();
  if (existingCount > 0) {
    console.log(`Services collection already has ${existingCount} entries; skipping seed.`);
    return;
  }

  await Service.insertMany(SAMPLE_SERVICES);
  console.log(`Seeded ${SAMPLE_SERVICES.length} sample salon services.`);
}

async function runSeed() {
  try {
    validateRuntimeEnv();
    await connectDB();
    await seedAdmin();
    await seedServices();
    console.log("Database seed completed successfully.");
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error("Database seed failed:", error);
    process.exit(1);
  }
}

runSeed();
