ALTER TABLE mail_drafts
  ADD COLUMN compose_mode text NOT NULL DEFAULT 'compose'
    CHECK (compose_mode IN ('compose', 'reply', 'replyAll', 'forward')),
  ADD COLUMN html_body text NOT NULL DEFAULT ''
    CHECK (char_length(html_body) <= 200000),
  ADD COLUMN in_reply_to text,
  ADD COLUMN references_header text;

ALTER TABLE mail_drafts
  DROP CONSTRAINT mail_drafts_text_body_check,
  ADD CONSTRAINT mail_drafts_text_body_check
    CHECK (char_length(text_body) <= 30000);

ALTER TABLE customer_communications
  DROP CONSTRAINT customer_communications_text_body_check,
  ADD CONSTRAINT customer_communications_text_body_check
    CHECK (char_length(text_body) BETWEEN 1 AND 35000),
  DROP CONSTRAINT customer_communications_html_body_check,
  ADD CONSTRAINT customer_communications_html_body_check
    CHECK (char_length(html_body) BETWEEN 1 AND 250000);
