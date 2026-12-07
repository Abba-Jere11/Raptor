CREATE TABLE staff_notification_reads (
  staff_id uuid NOT NULL REFERENCES staff_users (id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('approval', 'enquiry', 'vehicle_request', 'quote', 'order', 'shipment')),
  source_id uuid NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (staff_id, source_type, source_id)
);

COMMENT ON TABLE staff_notification_reads IS
  'Per-staff read receipts for dashboard notifications derived from existing operational records.';

ALTER TABLE staff_notification_reads ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE staff_notification_reads FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE staff_notification_reads TO authenticated;

CREATE POLICY staff_notification_reads_select ON staff_notification_reads
  FOR SELECT TO authenticated
  USING (is_aal2() AND is_active_staff() AND staff_id = auth.uid());

CREATE POLICY staff_notification_reads_insert ON staff_notification_reads
  FOR INSERT TO authenticated
  WITH CHECK (is_aal2() AND is_active_staff() AND staff_id = auth.uid());

