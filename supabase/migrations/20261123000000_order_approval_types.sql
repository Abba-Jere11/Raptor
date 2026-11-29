-- Milestone 8: approval kinds for refunds, write-offs and gated-step overrides.
-- Separate file so the new enum values are committed before the orders migration uses them.

ALTER TYPE approval_type ADD VALUE IF NOT EXISTS 'refund';
ALTER TYPE approval_type ADD VALUE IF NOT EXISTS 'write_off';
ALTER TYPE approval_type ADD VALUE IF NOT EXISTS 'status_override';
