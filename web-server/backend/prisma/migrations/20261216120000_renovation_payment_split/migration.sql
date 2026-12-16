-- Fill missing nodes and replace the previous renovation default. Leave order plans intact.
UPDATE service_items
SET mobile_data = jsonb_set(
  mobile_data, '{paymentNodes}',
  '[{"name":"首付款","percent":20},{"name":"二期材料付款","percent":30},{"name":"尾款","percent":50}]'::jsonb
)
WHERE (
  mobile_data->>'businessType' = 'RENOVATION'
  OR (COALESCE(mobile_data->>'businessType', '') = '' AND category_id = 'renovation')
)
AND (
  COALESCE(mobile_data->'paymentNodes', 'null'::jsonb) IN ('null'::jsonb, '[]'::jsonb)
  OR mobile_data->'paymentNodes' = '[{"name":"首付款","percent":100},{"name":"二期材料付款","percent":0},{"name":"尾款","percent":0}]'::jsonb
);
