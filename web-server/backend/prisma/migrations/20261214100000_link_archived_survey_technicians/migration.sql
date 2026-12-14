-- Only link legacy archives whose saved name identifies one technician in the order's city.
WITH survey_owners AS (
  SELECT o.id AS order_id, MIN(t.id) AS technician_id
  FROM orders o
  JOIN technicians t ON t.city = o.city
    AND t.name = o.task_data #>> '{surveyArchive,technicianName}'
  WHERE o.task_data #> '{surveyArchive,surveyReportSubmitted}' = 'true'::jsonb
    AND o.task_data #>> '{surveyArchive,assigneeId}' IS NULL
  GROUP BY o.id
  HAVING COUNT(*) = 1
)
UPDATE orders o
SET task_data = jsonb_set(o.task_data, '{surveyArchive,assigneeId}', to_jsonb(s.technician_id))
FROM survey_owners s
WHERE o.id = s.order_id
  AND o.task_data #>> '{surveyArchive,assigneeId}' IS NULL;
