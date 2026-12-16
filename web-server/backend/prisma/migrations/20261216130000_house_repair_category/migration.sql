-- Keep the two repair services separate from the renovation with the same name.
BEGIN;

UPDATE mobile_content
SET value = value || jsonb_build_array(jsonb_build_object(
  'id', 'house-repair', 'code', 'CAT014',
  'name', jsonb_build_object('zh', '房屋维修', 'zh-TW', '房屋維修', 'en', 'Home repairs', 'ms', 'Pembaikan rumah'),
  'enabled', true, 'visible', false, 'primary', false, 'parentId', '', 'sort', 6,
  'emoji', '', 'icon', 'home-wrench', 'color', '#EFF8F2', 'imageUrl', '', 'bannerUrl', ''
))
WHERE key = 'categories'
  AND NOT value @> '[{"id":"house-repair"}]'::jsonb
  AND EXISTS (
    SELECT 1 FROM service_items
    WHERE category_id = 'renovation' AND mobile_data->>'businessType' = 'REPAIR'
      AND code IN ('RN-KITCHEN', 'svc-bathroom-renovation')
  );

UPDATE service_items
SET category_id = 'house-repair',
    mobile_data = jsonb_set(mobile_data, '{categoryId}', '"house-repair"'::jsonb)
WHERE category_id = 'renovation' AND mobile_data->>'businessType' = 'REPAIR'
  AND code IN ('RN-KITCHEN', 'svc-bathroom-renovation')
  AND EXISTS (
    SELECT 1 FROM mobile_content WHERE key = 'categories' AND value @> '[{"id":"house-repair"}]'::jsonb
  );

COMMIT;
