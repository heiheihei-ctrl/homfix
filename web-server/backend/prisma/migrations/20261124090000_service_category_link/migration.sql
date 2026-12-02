-- 服务项目分类改为引用「分类管理」(mobile_content.categories) 中的分类标识
ALTER TABLE "service_items" ADD COLUMN "category_id" VARCHAR(32);
CREATE INDEX "service_items_category_id_idx" ON "service_items"("category_id");

-- 回填：优先取 App 端已维护的 mobile_data.categoryId，其次按编码/枚举映射
UPDATE "service_items"
SET "category_id" = CASE
  WHEN NULLIF("mobile_data"->>'categoryId', '') = 'center' THEN CASE "code"
    WHEN 'svc-smart-lock' THEN 'locksmith'
    WHEN 'svc-water-purifier' THEN 'drain'
    WHEN 'svc-custom-cabinet' THEN 'renovation'
    WHEN 'svc-solar-panel' THEN 'electrical'
    ELSE 'repair'
  END
  WHEN NULLIF("mobile_data"->>'categoryId', '') IS NOT NULL THEN "mobile_data"->>'categoryId'
  WHEN "code" LIKE 'RN-%' THEN 'renovation'
  ELSE CASE "category"::text
    WHEN 'AIRCON' THEN 'appliance'
    WHEN 'APPLIANCE' THEN 'appliance'
    WHEN 'PLUMBING' THEN 'drain'
    WHEN 'ELECTRICAL' THEN 'electrical'
    WHEN 'CLEANING' THEN 'cleaning'
    ELSE 'repair'
  END
END;
