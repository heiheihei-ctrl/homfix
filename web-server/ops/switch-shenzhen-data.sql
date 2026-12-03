\set ON_ERROR_STOP on
-- Pass the target customer using psql -v customer_phone=...
BEGIN;
SELECT set_config('homfix.target_customer_phone', :'customer_phone', true);

-- Preserve center IDs so existing regional staff assignments remain valid.
UPDATE business_centers AS center
SET name = target.name,
    city = '深圳市',
    service_area = target.service_area,
    latitude = target.latitude,
    longitude = target.longitude
FROM (VALUES
  ('KL', '福田福保业务中心', '深圳市福田区福保街道广兰道6号东方河套科技大厦', 22.5087, 114.0525),
  ('PG', '南山科技园业务中心', '深圳市南山区粤海街道科技园及周边', 22.5439, 113.9505),
  ('JB', '罗湖东门业务中心', '深圳市罗湖区东门街道及周边', 22.5472, 114.1235),
  ('IP', '龙华民治业务中心', '深圳市龙华区民治街道及周边', 22.6163, 114.0448)
) AS target(code, name, service_area, latitude, longitude)
WHERE center.code = target.code;

DO $$
DECLARE
  customer_id text;
  customer_phone text;
  customer_state jsonb;
  center_id integer;
  houses jsonb;
  target_address constant jsonb := jsonb_build_object(
    'addressLine', '福田区福保街道广兰道6号东方河套科技大厦',
    'city', '深圳市', 'state', '广东省', 'postcode', '518038',
    'latitude', 22.5087, 'longitude', 114.0525
  );
BEGIN
  SELECT id INTO STRICT center_id FROM business_centers
  WHERE code = 'KL' AND city = '深圳市' AND status = 'OPEN';

  SELECT id, phone, state INTO STRICT customer_id, customer_phone, customer_state
  FROM mobile_accounts
  WHERE kind = 'customer' AND phone = current_setting('homfix.target_customer_phone')
  FOR UPDATE;

  IF jsonb_typeof(customer_state->'houses') = 'array'
     AND jsonb_array_length(customer_state->'houses') > 0 THEN
    SELECT jsonb_agg(house.item || target_address ORDER BY house.position) INTO houses
    FROM jsonb_array_elements(customer_state->'houses') WITH ORDINALITY AS house(item, position);
  ELSE
    houses := jsonb_build_array(jsonb_build_object(
      'id', 'homfix-shenzhen-house', 'label', '东方河套科技大厦', 'isDefault', true,
      'contactName', customer_phone, 'phone', customer_phone
    ) || target_address);
  END IF;

  UPDATE mobile_accounts
  SET state = jsonb_set(customer_state, '{houses}', houses),
      profile = jsonb_set(profile, '{centerId}', to_jsonb(center_id::text))
  WHERE id = customer_id;
  RAISE NOTICE 'Updated % house record(s) and the default business center for one customer.', jsonb_array_length(houses);
END $$;

COMMIT;
