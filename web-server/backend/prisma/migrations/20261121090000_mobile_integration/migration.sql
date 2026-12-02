ALTER TABLE "orders" ADD COLUMN "customer_id" TEXT,
  ADD COLUMN "technician_id" INTEGER,
  ADD COLUMN "mobile_data" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "task_data" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "service_items" ADD COLUMN "mobile_data" JSONB NOT NULL DEFAULT '{}';
CREATE TABLE "mobile_accounts" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "email" TEXT,
  "passwordHash" TEXT,
  "technicianId" INTEGER,
  "profile" JSONB NOT NULL DEFAULT '{}',
  "state" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "mobile_accounts_email_key" ON "mobile_accounts"("email");
CREATE UNIQUE INDEX "mobile_accounts_technicianId_key" ON "mobile_accounts"("technicianId");
CREATE UNIQUE INDEX "mobile_accounts_kind_phone_key" ON "mobile_accounts"("kind", "phone");
CREATE TABLE "mobile_content" ("key" TEXT NOT NULL PRIMARY KEY, "value" JSONB NOT NULL);
CREATE TABLE "mobile_otps" (
  "phone" TEXT NOT NULL PRIMARY KEY,
  "hash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
