-- CreateEnum
CREATE TYPE "BusinessCenterStatus" AS ENUM ('OPEN', 'CLOSED');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'branch';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "business_center_id" INTEGER;

-- CreateTable
CREATE TABLE "business_centers" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "manager" VARCHAR(64) NOT NULL,
    "status" "BusinessCenterStatus" NOT NULL DEFAULT 'OPEN',
    "fee_rate" DECIMAL(4,2) NOT NULL,
    "service_area" VARCHAR(120) NOT NULL,
    "city" VARCHAR(32) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_centers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "business_centers_code_key" ON "business_centers"("code");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_business_center_id_fkey" FOREIGN KEY ("business_center_id") REFERENCES "business_centers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
