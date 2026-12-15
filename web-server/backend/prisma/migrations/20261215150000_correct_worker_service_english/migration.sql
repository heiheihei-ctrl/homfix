-- Correct the English catalog names used by existing mobile work orders.
WITH names(zh, en) AS (
  VALUES
    ('水管漏水维修', 'Water pipe leak repair'),
    ('局部改造', 'Partial renovation'),
    ('厨房翻新', 'Kitchen renovation'),
    ('家电维修', 'Appliance repair'),
    ('空调清洗保养', 'Air conditioner cleaning and maintenance'),
    ('电路检修', 'Electrical inspection and repair'),
    ('全屋深度保洁', 'Whole-home deep cleaning'),
    ('空调安装', 'Air conditioner installation')
)
UPDATE "service_items" AS item
SET "mobile_data" = item."mobile_data" || jsonb_build_object(
  'localizedContent', COALESCE(item."mobile_data" -> 'localizedContent', '{}'::jsonb) || jsonb_build_object(
    'name', COALESCE(item."mobile_data" #> '{localizedContent,name}', '{}'::jsonb) ||
      jsonb_build_object('en', names.en)
  )
)
FROM names
WHERE item."name" = names.zh
  AND (
    NULLIF(BTRIM(COALESCE(item."mobile_data" #>> '{localizedContent,name,en}',
      item."mobile_data" #>> '{name,en}', '')), '') IS NULL
    OR COALESCE(item."mobile_data" #>> '{localizedContent,name,en}',
      item."mobile_data" #>> '{name,en}', '') ~ '[㐀-鿿]'
  );
