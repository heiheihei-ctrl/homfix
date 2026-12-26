ALTER TYPE "WorkerRole" ADD VALUE 'PROJECT_MANAGER';
ALTER TYPE "WorkerRole" ADD VALUE 'TECHNICIAN_PM';
ALTER TYPE "WorkerRole" ADD VALUE 'DESIGNER_PM';
ALTER TYPE "WorkerRole" ADD VALUE 'ALL';

ALTER TABLE "orders" ADD COLUMN "project_manager_id" INTEGER;
ALTER TABLE "orders" ADD COLUMN "manager_dispatch" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "orders_project_manager_id_idx" ON "orders"("project_manager_id");
