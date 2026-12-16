-- Fill missing nodes and replace the previous repair default. Leave order plans intact.
UPDATE service_items
SET mobile_data = jsonb_set(
  mobile_data, '{paymentNodes}',
  '[{"name":"首付款","percent":70},{"name":"尾款","percent":30}]'::jsonb
)
WHERE (
  mobile_data->>'businessType' = 'REPAIR'
  OR (COALESCE(mobile_data->>'businessType', '') = '' AND category_id IS DISTINCT FROM 'renovation')
)
AND (
  COALESCE(mobile_data->'paymentNodes', 'null'::jsonb) IN ('null'::jsonb, '[]'::jsonb)
  OR mobile_data->'paymentNodes' = '[{"name":"首付款","percent":100},{"name":"尾款","percent":0}]'::jsonb
);
