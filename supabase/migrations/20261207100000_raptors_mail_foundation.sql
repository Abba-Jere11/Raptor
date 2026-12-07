-- Raptors Mail: conversations reference existing business records; messages remain in
-- customer_communications so existing delivery history is preserved.

CREATE TABLE mail_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES customers (id) ON DELETE SET NULL,
  enquiry_id uuid UNIQUE REFERENCES enquiries (id) ON DELETE SET NULL,
  subject text NOT NULL DEFAULT '' CHECK (char_length(subject) <= 200),
  created_by uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mail_conversations_customer_idx ON mail_conversations (customer_id, updated_at DESC);
CREATE INDEX mail_conversations_updated_idx ON mail_conversations (updated_at DESC);

INSERT INTO mail_conversations (customer_id, enquiry_id, subject, created_at, updated_at)
SELECT customer_id, id, coalesce(subject, ''), created_at, updated_at
FROM enquiries
ON CONFLICT (enquiry_id) DO NOTHING;

CREATE FUNCTION create_enquiry_mail_conversation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  INSERT INTO mail_conversations (customer_id, enquiry_id, subject, created_at, updated_at)
  VALUES (NEW.customer_id, NEW.id, coalesce(NEW.subject, ''), NEW.created_at, NEW.updated_at)
  ON CONFLICT (enquiry_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enquiry_mail_conversation_after_insert
  AFTER INSERT ON enquiries
  FOR EACH ROW EXECUTE FUNCTION create_enquiry_mail_conversation();

ALTER TABLE customer_communications
  ADD COLUMN mail_conversation_id uuid REFERENCES mail_conversations (id) ON DELETE SET NULL,
  ADD COLUMN to_emails text[] NOT NULL DEFAULT '{}',
  ADD COLUMN cc_emails text[] NOT NULL DEFAULT '{}',
  ADD COLUMN bcc_emails text[] NOT NULL DEFAULT '{}',
  ADD COLUMN from_email text,
  ADD COLUMN direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('inbound', 'outbound')),
  ADD COLUMN message_id text,
  ADD COLUMN in_reply_to text,
  ADD COLUMN references_header text;

CREATE INDEX customer_communications_conversation_idx
  ON customer_communications (mail_conversation_id, created_at);
CREATE UNIQUE INDEX customer_communications_message_id_idx
  ON customer_communications (message_id) WHERE message_id IS NOT NULL;

UPDATE customer_communications AS communication
SET mail_conversation_id = conversation.id
FROM mail_conversations AS conversation
WHERE communication.enquiry_id = conversation.enquiry_id
  AND communication.mail_conversation_id IS NULL;

CREATE FUNCTION attach_communication_to_enquiry_conversation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.mail_conversation_id IS NULL AND NEW.enquiry_id IS NOT NULL THEN
    SELECT id INTO NEW.mail_conversation_id
    FROM mail_conversations
    WHERE enquiry_id = NEW.enquiry_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER customer_communication_mail_conversation
  BEFORE INSERT OR UPDATE OF enquiry_id ON customer_communications
  FOR EACH ROW EXECUTE FUNCTION attach_communication_to_enquiry_conversation();

CREATE FUNCTION touch_mail_conversation_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.mail_conversation_id IS NOT NULL THEN
    UPDATE mail_conversations
    SET updated_at = now()
    WHERE id = NEW.mail_conversation_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER customer_communication_touch_mail_conversation
  AFTER INSERT OR UPDATE OF mail_conversation_id, status ON customer_communications
  FOR EACH ROW EXECUTE FUNCTION touch_mail_conversation_updated_at();

CREATE TABLE mail_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES staff_users (id) ON DELETE CASCADE,
  mail_conversation_id uuid REFERENCES mail_conversations (id) ON DELETE SET NULL,
  enquiry_id uuid REFERENCES enquiries (id) ON DELETE SET NULL,
  customer_id uuid REFERENCES customers (id) ON DELETE SET NULL,
  to_emails text[] NOT NULL DEFAULT '{}',
  cc_emails text[] NOT NULL DEFAULT '{}',
  bcc_emails text[] NOT NULL DEFAULT '{}',
  subject text NOT NULL DEFAULT '' CHECK (char_length(subject) <= 200),
  text_body text NOT NULL DEFAULT '' CHECK (char_length(text_body) <= 10000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mail_drafts_owner_updated_idx ON mail_drafts (created_by, updated_at DESC);

CREATE TABLE mail_conversation_states (
  mail_conversation_id uuid NOT NULL REFERENCES mail_conversations (id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES staff_users (id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  is_starred boolean NOT NULL DEFAULT false,
  snoozed_until timestamptz,
  archived_at timestamptz,
  trashed_at timestamptz,
  spam_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (mail_conversation_id, staff_id)
);

CREATE INDEX mail_conversation_states_starred_idx
  ON mail_conversation_states (staff_id, updated_at DESC) WHERE is_starred;
CREATE INDEX mail_conversation_states_snoozed_idx
  ON mail_conversation_states (staff_id, snoozed_until) WHERE snoozed_until IS NOT NULL;
CREATE INDEX mail_conversation_states_archive_idx
  ON mail_conversation_states (staff_id, archived_at DESC) WHERE archived_at IS NOT NULL;
CREATE INDEX mail_conversation_states_trash_idx
  ON mail_conversation_states (staff_id, trashed_at DESC) WHERE trashed_at IS NOT NULL;
CREATE INDEX mail_conversation_states_spam_idx
  ON mail_conversation_states (staff_id, spam_at DESC) WHERE spam_at IS NOT NULL;

CREATE TABLE mail_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES staff_users (id) ON DELETE CASCADE,
  draft_id uuid REFERENCES mail_drafts (id) ON DELETE CASCADE,
  communication_id uuid REFERENCES customer_communications (id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  filename text NOT NULL CHECK (char_length(filename) BETWEEN 1 AND 180),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  byte_size bigint NOT NULL CHECK (byte_size BETWEEN 1 AND 10485760),
  source_kind text NOT NULL DEFAULT 'upload' CHECK (source_kind IN ('upload', 'quotation', 'invoice', 'vehicle_image')),
  source_record_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mail_attachment_parent_check CHECK (num_nonnulls(draft_id, communication_id) = 1)
);

CREATE INDEX mail_attachments_draft_idx ON mail_attachments (draft_id, created_at);
CREATE INDEX mail_attachments_communication_idx ON mail_attachments (communication_id, created_at);

ALTER TABLE mail_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE mail_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE mail_conversation_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE mail_attachments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE mail_conversations, mail_drafts, mail_conversation_states, mail_attachments FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE mail_conversations, mail_drafts, mail_conversation_states, mail_attachments TO service_role;
GRANT UPDATE ON TABLE customer_communications TO service_role;

-- Mail objects are accessed only by CEO-authorized server code through the service role.
-- No authenticated or public storage policies are created for this private bucket.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mail-attachments',
  'mail-attachments',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

COMMENT ON TABLE mail_conversations IS
  'Mail conversation context referencing existing customers and enquiries; does not duplicate enquiry records.';
COMMENT ON TABLE mail_conversation_states IS
  'Per-CEO email folder state, independent of enquiry business status.';
COMMENT ON TABLE mail_drafts IS
  'Persistent private CEO compose drafts.';
COMMENT ON TABLE mail_attachments IS
  'Private mail files; object paths are served only by CEO-authorized routes.';
