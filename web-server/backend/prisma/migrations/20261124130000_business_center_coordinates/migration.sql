-- 业务中心经纬度（App 定位最近业务中心）
ALTER TABLE "business_centers" ADD COLUMN "latitude" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "business_centers" ADD COLUMN "longitude" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- 现有城市默认坐标（马来西亚主要城市）
UPDATE "business_centers" SET "latitude" = 3.1390, "longitude" = 101.6869 WHERE "city" = 'Kuala Lumpur';
UPDATE "business_centers" SET "latitude" = 5.4141, "longitude" = 100.3288 WHERE "city" = 'Penang';
UPDATE "business_centers" SET "latitude" = 1.4927, "longitude" = 103.7414 WHERE "city" = 'Johor Bahru';
UPDATE "business_centers" SET "latitude" = 4.5975, "longitude" = 101.0901 WHERE "city" = 'Ipoh';
UPDATE "business_centers" SET "latitude" = 3.0738, "longitude" = 101.5183 WHERE "city" = 'Shah Alam';
UPDATE "business_centers" SET "latitude" = 3.1073, "longitude" = 101.6067 WHERE "city" = 'Petaling Jaya';
UPDATE "business_centers" SET "latitude" = 2.1896, "longitude" = 102.2501 WHERE "city" = 'Melaka';
UPDATE "business_centers" SET "latitude" = 2.7297, "longitude" = 101.9381 WHERE "city" = 'Seremban';
