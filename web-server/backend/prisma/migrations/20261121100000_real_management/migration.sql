CREATE TABLE "management_records" (
  "id" TEXT PRIMARY KEY,
  "module" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "management_records_module_idx" ON "management_records"("module");
CREATE TABLE "technician_settlements" (
  "id" SERIAL PRIMARY KEY,
  "orderNo" TEXT NOT NULL UNIQUE,
  "amount" DECIMAL(12,2) NOT NULL,
  "commission" DECIMAL(12,2) NOT NULL,
  "paidAt" TIMESTAMP(3)
);
