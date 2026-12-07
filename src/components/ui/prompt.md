# RAPTORS AUTO GROUP
# MASTER IMPLEMENTATION PROMPT
## Inbox, Enquiries, Customer Communication, Quotations, Orders & Payments

### PROJECT OBJECTIVE

Transform the existing Raptors Auto Group administration experience into a professional, premium customer communication and management system.

The work focuses on:

- Centralised Inbox navigation.
- Enquiries overview and management.
- Individual enquiry detail pages.
- Manual customer email replies.
- Email communication history.
- Quotation preparation and delivery.
- Order and payment communications.
- Consistent, branded email templates.

The existing system has working enquiry submission, enquiry references, automatic acknowledgement emails, vehicle associations and quotation functionality.

PRESERVE THESE WORKING FEATURES.

This is a controlled UI/UX improvement and workflow enhancement, not a ground-up rebuild.

The implementation must be completed in the milestones below, in their specified order.

---

# MILESTONE 0 — EXISTING SYSTEM AUDIT

Before modifying anything, inspect the existing application.

Specifically inspect:

1. The existing enquiry listing route, currently accessible at `/ceo/enquiries`.
2. The individual enquiry detail route, currently accessible at `/ceo/enquiries/[id]`.
3. Existing enquiry database models and relationships.
4. Existing enquiry submission and automatic acknowledgement email functionality.
5. Existing status and ownership management.
6. Existing quotation creation and sending functionality.
7. Existing email provider, templates, sending services and configuration.
8. Existing customers, orders and payment modules.
9. Existing sidebar and CEO navigation structure.
10. Existing shared components, layout, fonts and brand assets.

Use the actual existing routes and architecture discovered in the repository. Do not introduce alternative routes merely because this specification uses shortened route names.

### Audit requirements

Identify exactly:

- What currently works.
- What needs visual improvement.
- What functionality is missing.
- What can be reused.
- Whether additional database records or migrations are genuinely necessary.

Do not make unnecessary database changes.

Do not replace working email infrastructure.

After the audit, proceed through the implementation milestones.

---

# MILESTONE 1 — CENTRAL INBOX NAVIGATION

## 1.1 Sidebar restructuring

Introduce a main sidebar navigation item called **Inbox**.

Make it expandable, with these submenu items:

- All Inbox
- Enquiries
- Vehicle Requests
- Quotations
- Orders
- Payments

Customers should remain accessible as a separate navigation section.

Preserve other existing navigation sections, including Home, Approvals, Finance, Vehicles, Shipments and administration-related pages.

Do not remove existing functionality simply to simplify the sidebar.

## 1.2 All Inbox

Introduce a central Inbox overview that brings together existing customer-related records requiring attention.

It should provide a unified view of relevant incoming enquiries, vehicle requests, quotations, orders and payments.

The records must retain their original identities and relationships.

Do not duplicate records or create disconnected versions of existing entities.

The All Inbox page should allow the CEO to identify:

- New customer enquiries.
- Customer communications awaiting a reply.
- Outstanding quotation activities.
- Orders requiring attention.
- Payment-related customer communications.

Use category labels so the CEO can immediately understand what type of record they are viewing.

Where practical, provide category filters and pending counts.

## 1.3 Navigation behaviour

The Inbox parent should expand and collapse.

Its selected submenu should be visibly highlighted.

Direct navigation to existing pages must continue working.

Preserve existing route structures, permissions and access control.

---

# MILESTONE 2 — ENQUIRIES OVERVIEW (`/ceo/enquiries`)

This page needs a proper UI/UX redesign.

The existing table contains useful information and should remain the foundation.

However, improve its presentation and organisation.

## 2.1 Page structure

Introduce a clear page heading:

**Enquiries**

Supporting description:

"Manage customer enquiries, follow-ups and vehicle-related conversations."

The page should have a clean, organised layout, with appropriate spacing between the heading, summary information, filters and records.

## 2.2 Summary cards

Introduce compact summary cards where they provide useful information:

- Total Enquiries.
- New Enquiries.
- Awaiting Response.
- Contacted.

These should be real database-backed figures, not hardcoded numbers.

Clicking a card should apply the corresponding filter where applicable.

Avoid oversized dashboard cards. This is an operational inbox, not an analytics dashboard.

## 2.3 Status navigation

Retain the existing status categories:

- Open
- New
- Contacted
- Quoted
- Negotiating
- Won
- Lost
- Spam

Present them as clean filter tabs or segmented navigation.

Keep the existing status meanings and query behaviour.

Do not invent new statuses or change existing business rules without a genuine requirement.

## 2.4 Enquiries table

Redesign the existing table with a clear information hierarchy.

Recommended columns:

| Column | Information |
|---|---|
| Customer | Customer name and enquiry reference |
| Enquiry | Enquiry type and original subject/message preview |
| Vehicle | Associated vehicle or General Enquiry |
| Owner | Assigned employee |
| Response | Waiting time or actual response time |
| Received | Date and time received |
| Status | Current enquiry status |

Customer names should be visually prominent.

Enquiry reference numbers should appear beneath the customer name in smaller, muted typography.

The vehicle column should show the relevant vehicle model when available.

For general enquiries without an associated vehicle, display "General Enquiry".

The response column should distinguish between:

- Awaiting response.
- Replied.
- No response recorded.

Use actual communication records and existing response calculations.

Do not assume an enquiry has been answered simply because its status was changed.

## 2.5 Search and filtering

Provide a search field that supports:

- Customer name.
- Enquiry reference.
- Email address.
- Vehicle name.

Provide useful filters for:

- Status.
- Owner.
- Enquiry type.
- Date received.

Default ordering should remain newest first.

Preserve pagination and existing query-string filtering where implemented.

## 2.6 Table interactions

The entire enquiry row should be clickable.

Clicking a record should open its corresponding individual enquiry page.

Maintain the selected filter when the CEO returns to the overview.

Provide clear hover states, loading states and empty states.

Make the table responsive without allowing important information to become unreadable.

---

# MILESTONE 3 — INDIVIDUAL ENQUIRY DETAIL PAGE

Route:

`/ceo/enquiries/[id]`

This is the most important UI/UX improvement.

The existing screenshot shows a two-column arrangement:

- Customer/enquiry information on the left.
- Status and ownership on the right.
- Vehicle details below.
- A quotation card on the right.

Preserve the clean two-column approach, but redesign the information hierarchy.

The quotation card must no longer dominate an ordinary enquiry.

## 3.1 Page header

Introduce a proper detail-page header containing:

- Breadcrumb: Inbox / Enquiries.
- Customer name.
- Enquiry reference.
- Current status badge.
- Enquiry type.
- Back to enquiries action.

The CEO should immediately understand which customer and enquiry they are viewing.

## 3.2 Main content layout

Use a two-column responsive layout.

The main column should contain:

**A. Customer information**

Display:

- Full name.
- Email address.
- WhatsApp number.
- Preferred contact method.
- Shipping destination.
- Received date and time.
- Original referring page.

Provide convenient actions for contacting the customer.

**B. Original enquiry**

This must be a dedicated and clearly visible section.

Display the customer's actual message without truncating important information.

Display the original enquiry type or subject.

For example:

- General Enquiry.
- Vehicle Enquiry.
- Quote Request.

A customer who submits a general enquiry must not automatically be classified as someone requesting a quotation.

**C. Vehicle information**

When an enquiry relates to a vehicle, display a proper vehicle information card.

Include:

- Vehicle image where available.
- Full vehicle name.
- Vehicle reference.
- Price and currency.
- Availability status.
- Link to the vehicle listing.

Use the existing vehicle data and relationships.

For enquiries without a vehicle, do not display an empty vehicle card.

## 3.3 Right sidebar

The right column should contain:

**A. Status and Owner**

Retain existing functionality for:

- Updating enquiry status.
- Assigning an owner.

Improve the visual presentation and save feedback.

**B. Enquiry Actions**

Provide appropriate actions:

- Reply by Email.
- Open WhatsApp.
- Prepare Quotation.
- Other existing relevant actions.

Reply by Email should be the primary customer communication action.

Quotation preparation must be a separate action.

For an enquiry explicitly marked as a quote request, make the quotation action contextually prominent.

For an ordinary enquiry, keep quotation preparation available as a secondary action rather than the primary focus.

Do not automatically launch the quotation workflow.

**C. Quotation Information**

Only display an active quotation summary when a quotation actually exists or has been created.

Do not display an empty quotation card as the dominant action for every enquiry.

When a quotation exists, provide access to its reference, status, amount and relevant actions.

---

# MILESTONE 4 — MANUAL EMAIL REPLY AND COMMUNICATION TIMELINE

This milestone introduces the central functionality currently missing from the enquiry experience.

## 4.1 Reply by Email

When the CEO clicks "Reply by Email", display a professional email composition interface within the enquiry page.

Prefer an expandable communication panel or well-designed composer section that does not navigate away from the enquiry.

The composer must contain:

**Recipient**

Automatically populate the customer's registered email address.

Allow editing only where appropriate.

**Subject**

Provide an editable subject.

Use a sensible default based on the enquiry, but allow the CEO to change it.

**Message**

Provide a proper writing area where the CEO can compose a personalised email.

The message must not be restricted to quotation templates.

The CEO should be able to explain vehicle availability, answer questions, request additional information, provide clarification or write any other relevant response.

Support readable formatting and line breaks.

**Actions**

- Preview Email.
- Cancel.
- Send Email.

Prevent accidental duplicate submissions while an email is being sent.

Provide clear success and failure feedback.

## 4.2 Email Preview

The preview must show the actual customer-facing email.

Include:

- Raptors Auto Group logo.
- Branded email header.
- Email subject.
- Composed message.
- Professional footer.
- Company signature.

The CEO should see what the customer will receive before sending.

## 4.3 Automatic acknowledgement versus manual reply

Keep these two processes separate.

Expected behaviour:

1. Customer submits enquiry.
2. Existing automatic acknowledgement is sent.
3. Enquiry is recorded in the database.
4. CEO opens the enquiry.
5. CEO writes a personalised manual response.
6. CEO previews and sends the response.
7. The manual email is recorded against the original enquiry.

Sending a manual response must not:

- Create a new enquiry.
- Send another automatic acknowledgement.
- Create a quotation automatically.
- Duplicate communication records.

The automatic acknowledgement must continue working as it does currently.

## 4.4 Communication timeline

Introduce a chronological communication history on the enquiry detail page.

Display:

- Original customer enquiry.
- Automatic acknowledgement email.
- Every manually sent email.
- Relevant quotation emails.
- Other relevant customer-facing notifications.

Each email entry should show:

- Communication type.
- Subject.
- Date and time.
- Recipient.
- Sending status.

Allow the CEO to expand an entry to read its full content.

Make it visually clear which messages were sent automatically and which were composed manually.

The timeline should feel similar to a professional CRM conversation history.

Do not present system notifications as if they were personally written by the CEO.

---

# MILESTONE 5 — QUOTATION WORKFLOW

Preserve the existing quotation creation system.

Improve its integration with enquiries.

## 5.1 Enquiry-to-quotation behaviour

An enquiry does not automatically become a quotation.

The CEO should decide when quotation preparation is necessary.

When a quotation is requested or appropriate, the CEO can launch the existing quotation preparation workflow.

The quotation should remain associated with:

- Customer.
- Original enquiry where applicable.
- Relevant vehicle.
- Quotation reference.

## 5.2 Quotation experience

Preserve the existing quotation fields, pricing logic, shipping options, validity, document generation and other established functionality.

Improve presentation and usability where needed.

The CEO should be able to review a quotation before sending it.

## 5.3 Quotation email

Send quotations using the shared branded email system.

The quotation email should:

- Clearly identify that it is a quotation.
- Include the quotation reference.
- Identify the customer and relevant vehicle.
- Provide the appropriate quotation document or existing secure quotation link.
- Include a professional introduction and closing.

Record the sent quotation email in the enquiry communication history where the quotation originated from an enquiry.

A quotation must not replace the original enquiry or its communication history.

---

# MILESTONE 6 — ORDERS, PAYMENTS AND OTHER CUSTOMER EMAILS

Extend the communication experience to existing order and payment modules.

Do not rebuild these modules.

The objective is to ensure that customer communication is consistent across the entire dealership.

Where appropriate, allow the CEO to send branded emails for:

**Orders**
- Order confirmation.
- Order progress.
- Order updates.
- Relevant order documentation.

**Payments**
- Payment instructions or requests.
- Payment confirmation.
- Payment-related updates.
- Relevant payment documentation.

Only send communications when appropriate to the actual transaction state.

Do not generate payment confirmations merely because a payment request was sent.

Do not change payment verification, order approval or transaction rules.

Associate every email with its originating customer and transaction.

Make the communication history accessible from the relevant record.

---

# MILESTONE 7 — BRANDED EMAIL TEMPLATE SYSTEM

Create or improve a reusable branded email presentation system.

All customer-facing emails must maintain one consistent Raptors Auto Group identity.

This includes:

- Automatic enquiry acknowledgements.
- Manual enquiry replies.
- Quotations.
- Order confirmations.
- Order updates.
- Payment emails.
- Other existing customer-facing email templates.

## 7.1 Branding

Use the existing approved Raptors Auto Group logo asset.

Ensure the updated logo is sufficiently prominent and correctly proportioned in every email template.

Do not stretch, distort or substitute the logo.

Use the established brand colours:

- White: #FFFFFF
- Light Grey: #E9EAEC
- Red: #C62838
- Slate: #68717B
- Dark: #24272B
- Grey: #B7BCC2

Maintain the existing brand typography where supported by email clients, with appropriate fallback fonts.

## 7.2 Email layout

Use a consistent professional layout:

1. Branded header and logo.
2. Clear email subject or contextual heading.
3. Personalised greeting.
4. Main email content.
5. Relevant vehicle, quotation, order or payment information.
6. Clear next step where appropriate.
7. Professional company signature.
8. Branded footer with configured company contact details.

The design should be clean, premium, restrained and suitable for a luxury automotive business.

Avoid oversized banners, unnecessary decoration and excessive graphics.

## 7.3 Different templates, consistent branding

Do not make every email identical.

A quotation should look and read like a quotation.

An acknowledgement should look and read like an acknowledgement.

A manual reply should preserve the CEO's personalised message.

An order or payment notification should communicate its specific purpose.

The shared design system should provide consistent branding without forcing identical content.

## 7.4 Email compatibility

Ensure templates render properly in common desktop and mobile email clients.

Use email-safe HTML and inline styles where required.

Ensure logos and other assets use appropriate accessible image URLs.

Sanitise any rich-text content before rendering HTML.

Do not expose internal information or administrative notes in customer emails.

---

# MILESTONE 8 — FINAL QUALITY ASSURANCE

Test the complete workflow from beginning to end.

### Enquiry submission

- Submit a general enquiry from the website.
- Submit a vehicle enquiry.
- Submit a quotation request.
- Confirm that each receives the correct enquiry classification.
- Confirm that the automatic acknowledgement works.

### Enquiry management

- Open the enquiries overview.
- Search by customer and reference.
- Filter by status.
- Open an individual enquiry.
- Review customer details and original message.
- Update status and owner.
- Return to the list without losing the selected context.

### Manual email

- Open an ordinary enquiry.
- Compose a personalised reply.
- Preview the email.
- Send it.
- Verify the recipient.
- Verify that the customer receives the branded email.
- Confirm the message appears in communication history.
- Confirm that no duplicate enquiry or automatic acknowledgement is generated.

### Quotations

- Open an ordinary enquiry.
- Confirm that quotation preparation is not forced.
- Open a quotation request.
- Prepare a quotation.
- Preview and send it.
- Confirm its relationship with the original enquiry.
- Confirm that the email is recorded.

### Orders and payments

Test relevant existing customer notification workflows.

Confirm that no existing payment, order or approval behaviour is broken.

### Email templates

Verify all existing customer-facing templates use the approved logo and consistent branding.

Test desktop and mobile rendering.

### Technical quality

Verify:

- Permissions.
- Email sending failures.
- Duplicate-send protection.
- Database consistency.
- Existing API integrations.
- Responsive design.
- Loading and empty states.
- No broken routes.
- No unrelated regressions.

Do not mark a milestone complete merely because its interface renders. Test its actual behaviour.

---

# DESIGN DIRECTION AND IMPLEMENTATION RULES

The entire administration experience must maintain the existing Raptors Auto Group premium design language.

Use the current typography, spacing principles, buttons, form controls, border treatments and overall visual identity.

The interface should be:

- Clean.
- Premium.
- Minimal.
- Functional.
- Easy to navigate.
- Consistent across all administration pages.

Avoid:

- Excessively rounded cards everywhere.
- Too many dashboard statistics.
- Oversized action buttons.
- Unnecessary empty cards.
- Repeated information.
- Large amounts of decorative text.
- Unnecessary modals.
- Confusing navigation.
- Different visual styles across related modules.

Maintain responsive behaviour across desktop, tablet and mobile.

## STRICT DEVELOPMENT INSTRUCTIONS

1. Complete the milestones sequentially.
2. Audit before modifying.
3. Reuse working components, services and business logic.
4. Do not rebuild the enquiry submission system.
5. Do not remove existing features or data.
6. Do not replace the existing email provider unnecessarily.
7. Do not alter unrelated vehicle, inventory, finance or dealership functionality.
8. Create migrations only when justified by the implementation.
9. Preserve existing authentication, permissions and access controls.
10. Do not introduce fake data or hardcoded dashboard figures.
11. Do not claim an email was delivered when only a sending request was accepted.
12. Verify every important interaction and workflow.

At the end of each milestone, document:

- What was implemented.
- Which files were changed.
- Whether a database migration was required.
- What was tested.
- Any remaining issues.

Continue to the next milestone after the current one passes its acceptance checks. Do not stop after producing an audit or design proposal.

If a genuine blocker prevents implementation, explain it precisely rather than silently skipping the functionality.

# FINAL EXPECTATION

Raptors Auto Group should have a professional central Inbox and customer communication experience.

The CEO should be able to open one enquiry, understand the customer, inspect the relevant vehicle, read the original message, compose and send a personalised branded email, review the entire communication history and prepare a quotation when appropriate.

The same communication experience should extend naturally into quotations, orders and payments.

**An enquiry is a conversation, not automatically a quotation. A quotation is a separate business document. An order is a transaction. A payment is a financial event. The system must respect these distinctions while bringing their customer communications together in one organised experience.**



### ADDITIONAL REQUIREMENT — VEHICLE IMAGES IN ALL RELEVANT CUSTOMER EMAILS

Vehicle imagery is an essential part of the Raptors Auto Group email experience. Do not omit it from vehicle-related customer communications.

**1. Actual vehicle image**

Whenever an enquiry, quotation or order is associated with a vehicle, automatically retrieve the vehicle's actual primary listing image from the existing vehicle database and media storage.

Do not use:
- Generic vehicle images.
- Stock photographs.
- AI-generated vehicle images.
- Images belonging to another vehicle.
- Placeholder images when an actual listing image exists.

**2. Email presentation**

Display the vehicle image prominently in a dedicated vehicle information section.

The image should:
- Be large and visually prominent.
- Maintain its original aspect ratio without distortion.
- Have an appropriate responsive layout.
- Appear above the vehicle name, reference and price.
- Be clickable and lead to the corresponding vehicle listing where appropriate.

Use a premium, clean presentation consistent with the Raptors Auto Group brand.

**3. Vehicle information**

Under the image, display relevant information:

- Full vehicle name.
- Model and variant.
- Vehicle reference.
- Listed price and currency.
- Availability, where appropriate.
- View Vehicle link.

Only display information that exists and is relevant to the communication.

**4. Multiple vehicle photographs**

Where the vehicle has an existing image gallery, support an optional small selection of additional photographs.

Keep the email lightweight and professional. The primary photograph must remain the most prominent.

**5. Email composer and preview**

The CEO must see the actual vehicle photograph inside the email preview before sending.

Use exactly the same image source in the preview and delivered email.

The image must not disappear when the email is sent.

**6. Image delivery and compatibility**

Use publicly accessible HTTPS image URLs supported by the existing media infrastructure.

Ensure images load in common email clients, including Gmail and Outlook.

Use appropriate image dimensions, responsive sizing and descriptive alternative text.

Do not depend on locally stored images or authenticated browser-only image URLs.

**7. Conditional behaviour**

- Vehicle enquiry: Show the associated vehicle image.
- Quote request: Show the associated vehicle image.
- Quotation email: Show the quoted vehicle image.
- Order email: Show the ordered vehicle image.
- General enquiry without a vehicle: Do not display an empty vehicle section.
- Missing vehicle image: Handle gracefully without displaying a broken image.

Preserve the existing vehicle-image associations and do not introduce duplicate media records.