-- Support the shared YARA failure-window circuit breaker without scanning the full audit table.
-- This index is additive and does not alter or delete historical scan records.
CREATE INDEX IF NOT EXISTS file_scan_history_yara_failure_window_idx
  ON private.file_scan_history (created_at DESC)
  WHERE stage = 'yara'
    AND verdict IN ('unavailable', 'error')
    AND COALESCE(metadata->>'failureCategory', '') <> 'circuit_open';

-- Rollback: DROP INDEX IF EXISTS private.file_scan_history_yara_failure_window_idx;
