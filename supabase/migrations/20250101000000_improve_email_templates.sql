-- Milestone: Improve automatic email templates with premium design and vehicle integration

-- Update enquiry_received template with new content
UPDATE email_templates
SET
  subject = 'We''ve received your enquiry | {{reference}}',
  eyebrow = 'Enquiry confirmation',
  heading = 'Thank you for getting in touch',
  body = 'Hello {{customer_name}},

Thank you for contacting Raptors Auto Group. We have successfully received your enquiry.

Your enquiry reference is {{reference}}. Our team will review your message and get back to you as soon as possible.

Thank you for considering Raptors Auto Group. We look forward to assisting you.',
  button_label = 'Explore our inventory'
WHERE key = 'enquiry_received' AND audience = 'customer' AND status = 'draft'
AND version = (SELECT MAX(version) FROM email_templates WHERE key = 'enquiry_received' AND audience = 'customer');

-- Update information_request template
UPDATE email_templates
SET
  subject = 'The details you asked for: {{vehicle_title}}',
  eyebrow = 'Your details',
  heading = 'Here is what you asked for',
  body = 'Hello {{customer_name}},

Thank you for your interest in {{vehicle_title}}. Your reference is {{reference}}.

You can see the photographs and specifications at any time on the vehicle page. When you are ready, reply to this email for a quotation with shipping to your port. There is no deadline.',
  button_label = 'See the vehicle →'
WHERE key = 'information_request' AND audience = 'customer' AND status = 'draft'
AND version = (SELECT MAX(version) FROM email_templates WHERE key = 'information_request' AND audience = 'customer');

-- Update invoice_sent template
UPDATE email_templates
SET
  subject = 'Your invoice from Raptors Auto Group — {{invoice_number}}',
  eyebrow = 'Invoice',
  heading = 'Your invoice is ready',
  body = 'Hello {{customer_name}},

Your invoice from Raptors Auto Group is ready.

Please review the invoice using the link below. It contains the full breakdown of the charges and the relevant payment information.

Invoice number: {{invoice_number}}

Amount due: {{amount_due}}

Due date: {{invoice_due_date}}

Thank you for choosing Raptors Auto Group. Please contact our team should you require any clarification.',
  button_label = 'View invoice'
WHERE key = 'invoice_sent' AND audience = 'customer' AND status = 'draft'
AND version = (SELECT MAX(version) FROM email_templates WHERE key = 'invoice_sent' AND audience = 'customer');

-- Create payment_received template if it doesn't exist
INSERT INTO email_templates (key, audience, name, subject, eyebrow, heading, body, button_label)
SELECT
  'payment_received', 'customer', 'Payment received',
  'Your payment has been received — {{payment_reference}}',
  'Payment confirmation',
  'Thank you. We''ve received your payment',
  'Hello {{customer_name}},

This is to confirm that Raptors Auto Group has successfully received your payment.

Payment reference: {{payment_reference}}

Amount received: {{payment_amount}}

Date received: {{payment_date}}

Thank you for your payment. Your account has been updated accordingly.

Should you have any questions, please reply to this email and our team will be happy to assist.',
  'View payment receipt'
WHERE NOT EXISTS (
  SELECT 1 FROM email_templates WHERE key = 'payment_received' AND audience = 'customer'
);

-- Create paid_in_full template if it doesn't exist
INSERT INTO email_templates (key, audience, name, subject, eyebrow, heading, body, button_label)
SELECT
  'paid_in_full', 'customer', 'Payment completed',
  'Invoice {{invoice_number}} — Paid in Full',
  'Payment completed',
  'Your invoice has been paid in full',
  'Hello {{customer_name}},

We are pleased to confirm that your invoice with Raptors Auto Group has been fully settled.

Invoice number: {{invoice_number}}

Total invoice amount: {{invoice_total}}

Total amount paid: {{amount_paid}}

Your outstanding balance is now zero.

Thank you for choosing Raptors Auto Group. We appreciate your business and look forward to serving you again.',
  'View your receipt'
WHERE NOT EXISTS (
  SELECT 1 FROM email_templates WHERE key = 'paid_in_full' AND audience = 'customer'
);

-- Update quotation_sent template
UPDATE email_templates
SET
  subject = 'Your quotation from Raptors Auto Group — {{quotation_number}}',
  eyebrow = 'Your quotation',
  heading = 'Your quotation is ready',
  body = 'Hello {{customer_name}},

Thank you for your interest in Raptors Auto Group.

We have prepared your quotation for {{vehicle_title}}.

Your quotation reference is {{quotation_number}}.

Please review the quotation using the button below. It contains the relevant vehicle, pricing and shipping information provided for your request.

Should you have any questions or wish to proceed, simply reply to this email. Our team will be happy to assist.

Thank you for considering Raptors Auto Group.',
  button_label = 'View quotation'
WHERE key = 'quotation_sent' AND audience = 'customer' AND status = 'draft'
AND version = (SELECT MAX(version) FROM email_templates WHERE key = 'quotation_sent' AND audience = 'customer');

-- Update staff_new_enquiry template
UPDATE email_templates
SET
  subject = 'New customer enquiry — {{reference}}',
  eyebrow = 'Internal notification',
  heading = 'A new enquiry has arrived',
  body = 'Hello,

A new enquiry has been submitted through the Raptors Auto Group website.

Please review the customer information and enquiry details below and follow up accordingly.

Customer: {{customer_name}}

Email: {{customer_email}}

Phone: {{customer_phone}}

Reference: {{reference}}

Enquiry type: {{enquiry_type}}

Vehicle: {{vehicle_title}}

Message: {{enquiry_message}}

Please open the enquiry in the administration dashboard to review and respond.',
  button_label = 'Open enquiry'
WHERE key = 'staff_new_enquiry' AND audience = 'staff' AND status = 'draft'
AND version = (SELECT MAX(version) FROM email_templates WHERE key = 'staff_new_enquiry' AND audience = 'staff');

-- Create payment_disputed template if it doesn't exist
INSERT INTO email_templates (key, audience, name, subject, eyebrow, heading, body, button_label)
SELECT
  'payment_disputed', 'customer', 'Payment disputed',
  'Your payment is under review — {{payment_reference}}',
  'Payment under review',
  'We''ve received your dispute notice',
  'Hello {{customer_name}},

Thank you for bringing this matter to our attention. We have received your dispute notice for the payment below and it is now under review.

Payment reference: {{payment_reference}}

Payment amount: {{payment_amount}}

Payment date: {{payment_date}}

Our finance team will investigate this matter thoroughly and contact you as soon as we have more information.

Should you have any questions in the meantime, please reply to this email.',
  NULL
WHERE NOT EXISTS (
  SELECT 1 FROM email_templates WHERE key = 'payment_disputed' AND audience = 'customer'
);
