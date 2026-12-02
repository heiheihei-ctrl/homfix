-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ServiceCategory" AS ENUM ('AIRCON', 'PLUMBING', 'ELECTRICAL', 'CLEANING', 'FURNITURE', 'APPLIANCE');

-- CreateEnum
CREATE TYPE "TechnicianStatus" AS ENUM ('AVAILABLE', 'BUSY', 'PENDING_AUDIT', 'DISABLED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'FPX', 'CARD', 'EWALLET');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('SUCCESS', 'PENDING', 'REFUNDED');

-- CreateEnum
CREATE TYPE "LeadSource" AS ENUM ('GOOGLE', 'FACEBOOK', 'REFERRAL', 'WHATSAPP', 'WALK_IN');

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'QUOTED', 'WON', 'LOST');

-- CreateTable
CREATE TABLE "orders" (
    "id" SERIAL NOT NULL,
    "order_no" VARCHAR(32) NOT NULL,
    "customer_name" VARCHAR(64) NOT NULL,
    "phone" VARCHAR(24) NOT NULL,
    "service_name" VARCHAR(64) NOT NULL,
    "category" "ServiceCategory" NOT NULL,
    "city" VARCHAR(32) NOT NULL,
    "address" VARCHAR(200) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "amount" DECIMAL(12,2) NOT NULL,
    "technician_name" VARCHAR(64),
    "scheduled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_items" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "category" "ServiceCategory" NOT NULL,
    "base_price" DECIMAL(10,2) NOT NULL,
    "duration_min" INTEGER NOT NULL,
    "cities" TEXT[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technicians" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "phone" VARCHAR(24) NOT NULL,
    "city" VARCHAR(32) NOT NULL,
    "skills" TEXT[],
    "rating" DECIMAL(2,1) NOT NULL,
    "order_count" INTEGER NOT NULL DEFAULT 0,
    "status" "TechnicianStatus" NOT NULL DEFAULT 'AVAILABLE',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "technicians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" SERIAL NOT NULL,
    "receipt_no" VARCHAR(32) NOT NULL,
    "order_no" VARCHAR(32) NOT NULL,
    "customer_name" VARCHAR(64) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'SUCCESS',
    "paid_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" SERIAL NOT NULL,
    "customer_name" VARCHAR(64) NOT NULL,
    "phone" VARCHAR(24) NOT NULL,
    "city" VARCHAR(32) NOT NULL,
    "source" "LeadSource" NOT NULL,
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_no_key" ON "orders"("order_no");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders"("status");

-- CreateIndex
CREATE INDEX "orders_city_idx" ON "orders"("city");

-- CreateIndex
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "service_items_code_key" ON "service_items"("code");

-- CreateIndex
CREATE INDEX "technicians_city_idx" ON "technicians"("city");

-- CreateIndex
CREATE UNIQUE INDEX "payments_receipt_no_key" ON "payments"("receipt_no");

-- CreateIndex
CREATE INDEX "payments_paid_at_idx" ON "payments"("paid_at");

-- CreateIndex
CREATE INDEX "leads_created_at_idx" ON "leads"("created_at");
