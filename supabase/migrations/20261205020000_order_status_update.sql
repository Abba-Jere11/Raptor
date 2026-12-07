-- Milestone 6: branded order progress communication.

INSERT INTO email_templates (
  key,
  audience,
  name,
  subject,
  eyebrow,
  heading,
  body,
  button_label,
  status
)
SELECT
  'order_status_update',
  'customer',
  'Order progress update',
  'Order {{order_reference}} update',
  'Order update',
  'Update on order {{order_reference}}',
  'Hello {{customer_name}},' || chr(10) || chr(10) ||
  '{{update_message}}' || chr(10) || chr(10) ||
  'Current status: {{order_status}}.' || chr(10) ||
  'Vehicle: {{vehicle_title}} ({{vehicle_reference}}).',
  NULL,
  'draft'
WHERE NOT EXISTS (
  SELECT 1
  FROM email_templates
  WHERE key = 'order_status_update'
    AND audience = 'customer'
);

INSERT INTO email_templates (
  key,
  audience,
  name,
  subject,
  eyebrow,
  heading,
  body,
  button_label,
  status
)
SELECT
  'order_confirmation',
  'customer',
  'Order confirmation',
  'Order {{order_reference}} confirmed',
  'Order confirmed',
  'Thank you for your order',
  'Hello {{customer_name}},' || chr(10) || chr(10) ||
  'We have confirmed order {{order_reference}}, based on quotation {{quote_number}}, for the {{vehicle_title}}.' || chr(10) ||
  'Vehicle reference: {{vehicle_reference}}.' || chr(10) || chr(10) ||
  'We will keep you informed as the order progresses.',
  NULL,
  'draft'
WHERE NOT EXISTS (
  SELECT 1
  FROM email_templates
  WHERE key = 'order_confirmation'
    AND audience = 'customer'
);
