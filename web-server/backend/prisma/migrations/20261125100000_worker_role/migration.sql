-- 服务者类型：技师 / 设计师（人员管理按类型区分）
CREATE TYPE "WorkerRole" AS ENUM ('TECHNICIAN', 'DESIGNER');

ALTER TABLE "technicians"
  ADD COLUMN "role" "WorkerRole" NOT NULL DEFAULT 'TECHNICIAN';

CREATE INDEX "technicians_role_idx" ON "technicians"("role");
