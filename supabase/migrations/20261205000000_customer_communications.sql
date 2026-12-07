-- Dedicated customer communication history for manual and future customer-facing emails.
-- notification_log remains the provider/template delivery-attempt log.

CREATE TABLE IF NOT EXISTS customer_communications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('manual_reply', 'acknowledgement', 'quotation', 'order', 'payment', 'invoice', 'receipt', 'other')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  enquiry_id uuid REFERENCES enquiries (id),
  quote_id uuid REFERENCES quotes (id),
  order_id uuid REFERENCES orders (id),
  to_email text NOT NULL CHECK (to_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(to_email) <= 254),
  subject text NOT NULL CHECK (char_length(trim(subject)) BETWEEN 1 AND 200),
  text_body text NOT NULL CHECK (char_length(text_body) BETWEEN 1 AND 10000),
  html_body text NOT NULL CHECK (char_length(html_body) BETWEEN 1 AND 50000),
  provider text NOT NULL DEFAULT 'none' CHECK (provider IN ('resend', 'mailpit', 'none')),
  provider_id text,
  error text,
  sent_by uuid NOT NULL REFERENCES staff_users (id),
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS customer_communications_idempotency_idx
  ON customer_communications (idempotency_key);
CREATE INDEX IF NOT EXISTS customer_communications_enquiry_idx
  ON customer_communications (enquiry_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_communications_quote_idx
  ON customer_communications (quote_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_communications_order_idx
  ON customer_communications (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_communications_sent_by_idx
  ON customer_communications (sent_by, created_at DESC);

ALTER TABLE customer_communications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE customer_communications FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE customer_communications TO service_role;

COMMENT ON TABLE customer_communications IS
  'Composed customer communications and delivery outcomes. Staff API access is limited to server actions; notification_log remains the template/provider attempt log.';
