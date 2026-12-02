-- CreateEnum
CREATE TYPE "Role" AS ENUM ('admin', 'manager', 'finance', 'staff');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "username" VARCHAR(64) NOT NULL,
    "password" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'staff',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dashboard_stats" (
    "id" SERIAL NOT NULL,
    "stat_date" DATE NOT NULL,
    "total_leads" INTEGER NOT NULL,
    "new_leads" INTEGER NOT NULL DEFAULT 0,
    "total_contract_amount" DECIMAL(14,2) NOT NULL,
    "today_received" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dashboard_stats_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "dashboard_stats_stat_date_key" ON "dashboard_stats"("stat_date");
