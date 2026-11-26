# SalonBook — Server (Express.js REST API)

SalonBook is a role-based salon appointment booking platform where customers can explore salon services, request appointments, manage pending bookings, and pay for confirmed appointments securely through Stripe, while salon administrators manage services, appointments, customers, and transactions.

## Important Features

- **JWKS-Based JWT Verification**: Verifies Better Auth JWT Bearer tokens via `jose` (`createRemoteJWKSet` + `jwtVerify`) against the Better Auth JWKS endpoint, with live MongoDB user lookup for real-time role and `isBlocked` enforcement.
- **Role-Based Access Control (RBAC)**: Strict server-side `requireAdmin` and `requireCustomer` middleware across all protected endpoints.
- **Salon Service Management**: Public active service listing with search by name, category filtering, and price sorting, plus Admin CRUD, active/inactive toggling, and deletion.
- **Object Storage Image Upload**: Keeps storage credentials strictly on the server via validated `multer` image uploads (`/api/upload/service-image` and `/api/upload/profile-image`) backed by S3-compatible Neon Object Storage (with optional ImgBB fallback).
- **Appointment Booking & Conflict Prevention**: Enforces active-service checks, future date validation, predefined slot availability, atomic MongoDB partial unique index against duplicate active bookings on the same date and time slot, and strict state transition rules.
- **Stripe Checkout & Verified Webhook**: Creates Stripe Checkout sessions for confirmed unpaid appointments and updates `paymentStatus` to `paid` and saves `transactions` **only** after verifying the `stripe-signature` webhook event.
- **User & Profile Management**: Admin customer directory with block/unblock controls and self-profile editing that blocks role/blocked-status tampering.

## Technology Stack

- **Runtime**: Node.js + TypeScript
- **Framework**: Express.js 5
- **Database**: MongoDB + Mongoose (`users`, `services`, `appointments`, `transactions`)
- **Authentication Verification**: `jose` (JWKS verification for Better Auth JWTs)
- **Validation**: Zod
- **Payments**: Stripe SDK + Raw-Body Webhook Verification
- **Media Hosting**: ImgBB REST API via Multer
- **Testing**: Vitest + Supertest

## Installation Instructions

```bash
git clone <YOUR_SERVER_REPO_URL>
cd salonbook-server
npm install
```

Create a `.env` file from `.env.example`:

```bash
cp .env.example .env
```

## How to Run the Project Locally

1. Fill in all required values in `.env`.
2. Seed the initial Admin account and 8 sample salon services:

```bash
npm run seed
```

3. Start the development server:

```bash
npm run dev
```

4. For local Stripe webhook testing, forward events using the Stripe CLI:

```bash
stripe listen --forward-to localhost:5000/api/payments/webhook
```

5. Build & run production bundle or run tests:

```bash
npm run build
npm start
npm test
```

## Required Environment Variables

> Variable names only — never commit actual secret values or `.env` files.

- `PORT`
- `NODE_ENV`
- `MONGODB_URI`
- `BETTER_AUTH_URL`
- `BETTER_AUTH_JWKS_URL`
- `BETTER_AUTH_SECRET`
- `CLIENT_URL`
- `ALLOWED_ORIGINS`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `AWS_ENDPOINT_URL_S3`
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_REGION`
- `S3_BUCKET`
- `IMGBB_API_KEY` (optional fallback)
- `SEED_ADMIN_NAME`
- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`

## Live Website Link

- **Live Website**: https://salonbook.eklas.tech
- **Live Server API**: https://salonbook-api.eklas.tech

## Client and Server Repository Links

- **Client Repository**: `<ADD_YOUR_CLIENT_GITHUB_REPO_URL_HERE>`
- **Server Repository**: `<ADD_YOUR_SERVER_GITHUB_REPO_URL_HERE>`
