-- Only reconcile the current, explicitly linked ticket. Never close a newer
-- request on the same order, or re-run acceptance, payment or settlement.
UPDATE orders AS o
SET status = 'COMPLETED',
    mobile_data = o.mobile_data || jsonb_build_object(
      'state', 'completed',
      'afterSale', (o.mobile_data->'afterSale') || jsonb_build_object(
        'status', CASE WHEN m.data->>'cancelled' = 'true' THEN 'CANCELLED' ELSE 'RESOLVED' END
      )
    ),
    updated_at = CURRENT_TIMESTAMP
FROM management_records AS m
WHERE m.module = 'after-sales'
  AND m.data->>'status' = 'DONE'
  AND m.id = o.mobile_data #>> '{afterSale,ticketId}'
  AND m.data->>'orderNo' = o.order_no
  AND o.status = 'PROCESSING'
  AND o.mobile_data->>'state' = 'after_sale'
  AND o.mobile_data #>> '{afterSale,status}' IN ('OPEN','PROCESSING')
  AND (o.mobile_data #>> '{afterSale,refundStatus}') IS DISTINCT FROM 'PENDING';
