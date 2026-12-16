-- Legacy credentials are checked by normalized number at submission time.
CREATE UNIQUE INDEX worker_identity_active_hash
ON management_records ((data->>'idNumberHash'))
WHERE module = 'worker-credentials' AND data->>'kind' = 'real-name'
  AND data->>'status' IN ('APPROVED', 'PENDING');
