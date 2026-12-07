# MASTER IMPLEMENTATION BRIEF
# RAPTORS AUTO GROUP — CEO DASHBOARD REDESIGN

## 1. YOUR ROLE AND OBJECTIVE

You are working on the existing Raptors Auto Group website and internal business management system.

Your task is to redesign and improve the existing CEO Dashboard into a sophisticated, premium, fully functional executive management dashboard.

This is not a request to create a generic admin template.

This is not a request to build a new standalone application.

This is not a request to replace the existing business management system.

You must work within the existing Raptors Auto Group project, understand its current architecture, inspect its existing functionality, and improve the CEO dashboard without breaking existing features.

The objective is to create a professional executive control centre from which the CEO can understand the company's operational activity, monitor customer interactions, identify outstanding work and navigate efficiently through all major business operations.

I am attaching a visual reference image.

**YOU MUST STUDY THE ATTACHED IMAGE BEFORE STARTING THE DESIGN.**

You must also read this entire implementation brief before writing code.

Do not assume you understand the design from the written instructions alone.

The screenshot and this brief must be considered together throughout implementation.

If any design decision appears inconsistent between the screenshot and the written brief, follow the written business and functional requirements while retaining the visual direction of the screenshot.

---

# 2. UNDERSTAND THE RAPTORS BUSINESS MODEL FIRST

Before implementation, understand how Raptors Auto Group operates.

Raptors Auto Group is an international luxury automotive dealership and vehicle sourcing business.

The company:

- Lists selected luxury and premium vehicles on its public website.
- Receives general customer enquiries.
- Receives enquiries about particular vehicles listed on its website.
- Receives vehicle sourcing requests from customers looking for vehicles not currently listed.
- Receives requests for quotations.
- Prepares and sends formal quotations to customers.
- Manages orders and customer purchasing processes.
- Records and manages payments.
- Coordinates relevant vehicle and shipping processes.
- Manages customers, vehicles, staff, pricing, destinations and website content.

The CEO dashboard is an internal management interface for overseeing these activities.

It must reflect the actual operational structure of the company.

It must not treat every customer interaction as the same type of record.

This distinction is extremely important.

## 2.1 Understand the difference between the business records

There are four distinct incoming enquiry categories:

1. General Enquiries.
2. Vehicle Enquiries.
3. Vehicle Sourcing Requests.
4. Quote Requests.

These are different types of customer submissions.

They must be organised under the Enquiries section.

However, quotations, orders and payments are separate business workflows.

Understand the distinction:

**General Enquiry**

A customer contacts Raptors with a general question or request for information.

Example:
A customer asks whether Raptors can assist with a particular matter.

**Vehicle Enquiry**

A customer is interested in a particular vehicle listed on the public website.

Example:
A customer clicks Send Me the Details or contacts Raptors about a listed Mercedes-Benz.

The record should retain its linked vehicle and inventory reference where applicable.

**Vehicle Sourcing Request**

A customer wants Raptors to source a vehicle that may not exist in the published inventory.

Example:
A customer wants a Honda 2013 Touring and asks Raptors to help find one.

This is not simply an enquiry about an existing inventory vehicle.

It is a sourcing workflow.

**Quote Request**

A customer explicitly requests a quotation or pricing information.

Example:
A customer uses the Get a Quote function on a vehicle listing.

This creates an incoming quote request.

It does not automatically create a formal quotation.

**Quotation**

A formal commercial quotation prepared by Raptors for a customer.

It can originate from an enquiry or quote request.

It has its own quotation reference, version history, pricing, currency, validity, status and sending process.

**Order**

A separate business record representing a customer's progression into an order.

**Payment**

A separate financial record associated with the relevant business transaction.

Do not merge these different records into one generic inbox.

---

# 3. FIRST: AUDIT THE EXISTING PROJECT

Before changing anything, inspect the existing project thoroughly.

Do not immediately start creating components.

Audit:

- Existing CEO dashboard.
- Existing CEO sidebar.
- Existing navigation and routing.
- Existing authentication and role permissions.
- Existing enquiries pages.
- Existing vehicle request pages.
- Existing quotations pages.
- Existing orders pages.
- Existing payments pages.
- Existing customer records.
- Existing vehicle records.
- Existing approval functionality.
- Existing notifications.
- Existing database models and relationships.
- Existing API endpoints and server actions.
- Existing dashboard data queries.
- Existing shared components and styling conventions.

Identify:

1. What currently exists.
2. What is already functional.
3. What is duplicated.
4. What is incomplete.
5. Which routes are currently in use.
6. Which database entities represent each business workflow.
7. Which components can be reused.
8. Which components require redesign.

Do not create duplicate database models simply because a new interface is being introduced.

Do not create duplicate customer records.

Do not create duplicate enquiry records.

Do not replace functioning backend logic with hardcoded frontend examples.

Preserve the existing authentication, permissions, business logic and data relationships.

If a proposed improvement requires a backend change, inspect the current implementation first and make the smallest appropriate change.

---

# 4. VISUAL DESIGN DIRECTION

The attached image is the primary visual inspiration.

The new dashboard should follow its overall design language.

## 4.1 Overall appearance

The interface should feel:

- Premium.
- Sophisticated.
- Executive.
- Modern.
- Professional.
- Clean.
- Data-focused.
- Confident.
- Carefully structured.

It should resemble a well-designed enterprise management system used by an established international automotive company.

Avoid the generic AI-generated dashboard appearance.

Do not use the typical template consisting of numerous identical rounded KPI cards, oversized empty spaces, gradients and random colourful icons.

Every section must have a clear operational purpose.

## 4.2 Brand identity

Use the established Raptors Auto Group identity.

Primary colours:

- White: #FFFFFF
- Light grey: #E9EAEC
- Raptors red: #C62838
- Slate grey: #68717B
- Charcoal: #24272B
- Silver grey: #B7BCC2

Use red selectively for:

- Active navigation.
- Important actions.
- Important notifications.
- Selected data points.
- Important statuses.

Do not make the entire interface red.

Use charcoal and black for the sidebar and selected functional panels.

Use white and subtle light-grey surfaces for the main workspace.

## 4.3 Typography

Use the existing project's typography where appropriate.

Preferred direction:

- Plus Jakarta Sans.
- Inter.
- Refined serif typography for selected editorial-style dashboard headings if appropriate.
- JetBrains Mono for small references, IDs and technical information.

Maintain excellent readability.

## 4.4 Interface components

Use:

- Clean tables.
- Subtle borders.
- Restrained shadows.
- Carefully spaced content.
- Consistent iconography.
- Clear typography hierarchy.
- Small, purposeful status badges.
- Sophisticated hover states.
- Consistent button styling.

Avoid:

- Excessive rounded cards.
- Excessive pill-shaped buttons.
- Unnecessary glassmorphism.
- Bright gradients.
- Random decorative illustrations.
- Promotional banners.
- Unnecessary vehicle photographs.
- Excessive animations.
- Generic stock dashboard imagery.

---

# 5. CEO DASHBOARD LAYOUT

Build the dashboard around the following structure.

## 5.1 Main sidebar

Create a premium dark charcoal sidebar.

The sidebar should contain:

- Raptors Auto Group logo.
- Main navigation.
- Expandable navigation groups.
- Active page indicator.
- Relevant notification counts.
- User/account area at the bottom.

The sidebar must be consistent throughout the CEO portal.

On desktop, it should remain visible.

On smaller screens, it should become a proper collapsible navigation drawer.

Do not allow the sidebar to occupy excessive horizontal space.

## 5.2 APPROVED SIDEBAR STRUCTURE

Use the following navigation architecture.

HOME

- Home

MANAGEMENT

- Approvals

INBOX

- Enquiries
  - General Enquiries
  - Vehicle Enquiries
  - Vehicle Sourcing Requests
  - Quote Requests
- Orders
- Payments

BUSINESS

- Quotations
- Customers
- Vehicles
- Shipments

CONFIGURATION

- Destinations & Rates
- Fees & Pricing
- Website Content
- Email Templates

ADMINISTRATION

- Staff & Roles
- Audit Log

This is the intended structure.

Do not introduce a second independent Vehicle Requests navigation item.

Vehicle Sourcing Requests must be accessible through the Enquiries dropdown.

Do not introduce a second independent Quote Requests navigation item.

Quote Requests must also be accessible through the Enquiries dropdown.

Quotations remain a separate top-level business section.

Orders and Payments remain separate top-level sections.

## 5.3 Enquiries navigation behaviour

The Enquiries navigation item must expand and collapse.

When expanded, display:

1. General Enquiries.
2. Vehicle Enquiries.
3. Vehicle Sourcing Requests.
4. Quote Requests.

Each category must lead to its appropriate existing or newly harmonised filtered view.

The main Enquiries page should provide access to all enquiry categories.

The CEO must be able to understand which category they are viewing.

Use clear active navigation states.

Do not create duplicate records when switching between category views.

The category views must filter the same underlying enquiry records where the current data model supports this.

If the current application uses separate entities for some workflows, preserve those relationships and provide a unified navigation experience without falsely merging their records.

---

# 6. TOP HEADER

Create a clean executive header in the main workspace.

Include:

- Current page title.
- Short contextual description.
- Current date, dynamically generated.
- Notification icon.
- CEO profile/avatar.
- Logged-in user name.
- Role indicator.
- Account dropdown.
- Sign out action.

Do not hardcode the date shown in the inspiration screenshot.

The date must reflect the actual current date.

Notifications must display real notification counts.

The profile must use the authenticated user.

Do not hardcode a sample CEO name.

---

# 7. DASHBOARD MAIN CONTENT

The dashboard must provide a meaningful operational overview.

It must answer these questions immediately:

- How much activity is coming into Raptors?
- How many enquiries require attention?
- How many vehicle sourcing requests are active?
- How many quotations are being prepared or awaiting a response?
- How many orders are in progress?
- Are there outstanding payments?
- What has happened recently?
- What requires the CEO's attention today?

Organise the page into the following sections.

## SECTION A — EXECUTIVE METRICS

At the top of the main content, introduce a carefully designed set of operational summary metrics.

Recommended metrics:

1. Total Enquiries.
2. Vehicle Sourcing Requests.
3. Active Quotations.
4. Active Orders.

Consider a separate payments summary if the available data supports it.

Each metric should display:

- Relevant count.
- Clear title.
- Optional comparison with a previous period, only when meaningful data is available.
- Small trend visualisation where supported.
- A link to the corresponding management page.

IMPORTANT:

Do not invent metrics.

Do not invent percentages.

Do not invent growth figures.

Do not fabricate trend indicators.

Use actual records and calculate the displayed values correctly.

If historical comparison data does not exist, simply display the current count without pretending there is a trend.

Avoid turning the metrics into four enormous decorative cards.

They should be compact, elegant and visually consistent.

## SECTION B — BUSINESS ACTIVITY

This should be one of the main visual features of the dashboard.

Create a sophisticated activity chart.

It should help the CEO understand business activity over time.

Where the existing data supports it, display:

- Incoming enquiries.
- Vehicle sourcing requests.
- Quotations created or sent.
- Orders received.

Provide time filters:

- 7 Days.
- 30 Days.
- 90 Days.
- 1 Year.

The chart must use real historical database records.

Do not create fake historical data to make the chart look populated.

If there is insufficient data, display a well-designed empty state explaining that more activity is needed to generate meaningful trends.

Use restrained colours consistent with Raptors branding.

The chart must have readable labels and tooltips.

## SECTION C — QUICK ACTIONS

Create a visually distinctive dark charcoal quick-actions panel.

It should complement the reference image.

Recommended actions:

1. Compose Email.
2. Create Vehicle Request.
3. Prepare Quotation.
4. Create Order.

Only include actions that correspond to actual supported functionality.

Each action must navigate to the appropriate existing workflow or open the appropriate creation interface.

Do not create buttons that look functional but do nothing.

Where an action requires an existing customer or enquiry, provide the appropriate selection process.

## SECTION D — RECENT ACTIVITY

This is an essential section.

The CEO needs to understand what has happened across the business.

Create a clean, professional activity table.

Suggested columns:

- Time / Date.
- Activity.
- Customer.
- Reference.
- Details.
- Status.

Examples of activity types, where supported by actual records:

- New general enquiry.
- New vehicle enquiry.
- Vehicle sourcing request received.
- Quote request received.
- Quotation created.
- Quotation sent.
- Quotation updated.
- Order received.
- Payment recorded.
- Shipment status changed.
- Approval submitted.

Each activity should link to its actual underlying record.

The activity feed should be generated from real system events or reliable existing record timestamps.

Do not fabricate activity.

Use appropriate icons and status indicators.

Show a manageable number of recent events, with a View All action.

The CEO should be able to open a record directly from the activity table.

## SECTION E — BUSINESS OVERVIEW

Create a compact visual breakdown of the company's operational activity.

Where appropriate, display the distribution of:

- Enquiries.
- Vehicle sourcing requests.
- Quotations.
- Orders.

Use a restrained donut chart or another appropriate visualisation.

All figures must be calculated from real database records.

Clearly label what is being measured.

Do not combine unrelated record types into a misleading total.

If the categories overlap because sourcing requests and quote requests are subsets of enquiries, clearly explain the counting method.

Do not double-count records.

If the underlying data does not support a meaningful breakdown, omit the chart rather than inventing figures.

## SECTION F — ATTENTION REQUIRED

I want this added to the dashboard because it is more useful to a CEO than decorative statistics.

Create a section showing items that require attention.

Examples:

- New enquiries awaiting a response.
- Vehicle sourcing requests requiring follow-up.
- Quotations still in draft.
- Quotations awaiting customer response.
- Expired or soon-to-expire quotations.
- Orders requiring action.
- Payments awaiting reconciliation or confirmation.
- Pending approvals.
- Overdue follow-ups.

Only show conditions that are actually represented by the current business logic and database.

Do not invent overdue statuses or deadlines.

Each item should have:

- Clear description.
- Relevant customer or reference.
- Date where available.
- Appropriate priority indicator.
- Direct link to the record.

Make this section easy to scan.

It should help the CEO decide what to do next.

---

# 8. IMPORTANT: DO NOT DUPLICATE THE EXISTING BUSINESS WORKFLOWS

The dashboard is the starting point for a larger redesign of the CEO portal.

It must establish a consistent architecture for the other pages.

The following principles must be followed.

### Enquiries

One central enquiry management system with four accessible categories:

- General Enquiries.
- Vehicle Enquiries.
- Vehicle Sourcing Requests.
- Quote Requests.

### Quotations

A separate quotation management module.

A quote request is not itself a quotation.

The CEO must be able to create a formal quotation from the relevant enquiry or request.

The quotation module will have its own editor, version history, customer-facing PDF and explicit sending process.

Do not rebuild that functionality as part of this dashboard task.

### Orders

A separate order management module.

Orders should maintain their relationship with the relevant customer, vehicle and quotation where applicable.

### Payments

A separate payment management module.

Payments must maintain their relationship with the appropriate order or transaction.

### Vehicles

A separate inventory and vehicle management module.

### Shipments

A separate shipment management module.

Do not merge these business functions into one large generic inbox.

---

# 9. NAVIGATION AND ROUTING REQUIREMENTS

The existing application uses CEO routes.

Examples include:

- /ceo
- /ceo/inbox
- /ceo/enquiries
- /ceo/quotes
- /ceo/orders
- /ceo/payments

Existing category and detail routes may also be present.

Before changing routing, inspect the current implementation.

Preserve working URLs wherever possible.

Do not arbitrarily rename routes.

If the navigation structure changes, map existing routes to the new navigation architecture carefully.

The following rules apply:

- The Enquiries parent item opens the overall enquiries view.
- Its children open the relevant category views.
- Orders opens the existing orders workflow.
- Payments opens the existing payments workflow.
- Quotations opens the existing quotations workflow.
- Other management links retain their existing destinations.

Avoid creating two URLs for the same function unless necessary for backward compatibility.

Where an existing standalone Vehicle Requests page is duplicated by the new Enquiries category, make the new category the primary navigation destination and handle the old route through a safe redirect or compatibility mechanism after checking existing dependencies.

Do not break links in emails, notifications or historical records.

---

# 10. FUNCTIONAL REQUIREMENTS

The redesigned dashboard must not be a static visual mockup.

It must work.

Implement:

- Functional sidebar navigation.
- Expandable Enquiries dropdown.
- Correct active navigation states.
- Responsive sidebar.
- Functional metric links.
- Functional quick actions.
- Working chart time filters.
- Working activity links.
- Working notification navigation.
- Authenticated profile menu.
- Sign out.
- Loading states.
- Error states.
- Empty states.

Use the existing application architecture and preferred patterns.

Do not introduce unnecessary new libraries.

If a suitable charting library already exists, reuse it.

All data must come from the real backend.

Do not place hardcoded customer names, sample transactions or invented business figures in production code.

---

# 11. RESPONSIVE DESIGN

The dashboard must work properly on:

- Large desktop.
- Standard desktop.
- Laptop.
- Tablet.
- Mobile.

Desktop:

- Persistent dark sidebar.
- Main content uses available horizontal space.
- Business Activity and Quick Actions can appear side by side.
- Recent Activity and Business Overview should form a balanced layout.

Tablet:

- Sidebar becomes collapsible.
- Metrics adapt to the available width.
- Tables remain usable.

Mobile:

- Sidebar becomes a navigation drawer.
- Header remains compact.
- Metrics stack or form a sensible grid.
- Charts resize correctly.
- Tables use a mobile-friendly presentation.
- Quick actions remain accessible.
- No horizontal overflow.
- No text clipping.

Do not simply shrink the desktop layout to fit mobile.

Design the mobile experience intentionally.

---

# 12. INTERACTION AND ANIMATION

Use subtle, professional interactions.

Examples:

- Smooth sidebar expansion.
- Refined active navigation transition.
- Subtle hover states.
- Smooth chart updates.
- Lightweight section transitions.
- Small button interaction feedback.
- Elegant notification dropdown.
- Smooth responsive navigation.

Avoid:

- Bouncing elements.
- Excessive animation.
- Large parallax effects.
- Decorative movement.
- Animations that interfere with operational use.

Performance and usability take priority.

---

# 13. SECURITY AND DATA INTEGRITY

This is an internal business system.

Preserve the existing authentication and role-based permissions.

Do not expose customer information to unauthorised users.

Do not bypass existing server-side permission checks.

Do not rely on frontend-only access restrictions.

Do not modify financial records or business statuses merely to make dashboard figures appear consistent.

All dashboard aggregations must respect the existing business logic.

The CEO should only see information permitted by the authenticated account.

---

# 14. DESIGN QUALITY CONTROL

Before considering the task complete, compare the implemented dashboard against the attached reference image.

Check the following:

- Does the sidebar feel premium?
- Is the visual hierarchy clear?
- Does the interface feel like an executive business system?
- Is the Raptors branding appropriately represented?
- Are the KPI metrics compact and useful?
- Is Business Activity visually prominent?
- Is the Quick Actions panel distinctive?
- Is Recent Activity easy to scan?
- Is Business Overview meaningful?
- Is Attention Required useful?
- Is the layout balanced?
- Is whitespace controlled?
- Does the design avoid the generic AI admin template appearance?

Remember:

The reference image is inspiration for the design language and layout.

It is not permission to copy its fake figures, sample customer records, promotional car banner or hardcoded date.

The actual Raptors business data must replace all illustrative content.

---

# 15. IMPLEMENTATION PROCESS

Follow this sequence.

### PHASE 1 — Audit

Inspect the existing codebase, routes, data models, existing CEO dashboard and business workflows.

Identify duplication and existing functionality.

### PHASE 2 — Architecture

Confirm the approved navigation structure.

Map the four enquiry categories to the correct existing records and routes.

Identify the real data sources for the dashboard metrics and activity.

### PHASE 3 — Dashboard Design

Implement the redesigned CEO dashboard using the attached reference image and this brief.

Prioritise visual quality and operational usability.

### PHASE 4 — Integration

Connect all dashboard elements to actual backend data.

Ensure navigation, filters, links and actions work correctly.

### PHASE 5 — Responsive Design

Test desktop, laptop, tablet and mobile.

### PHASE 6 — Quality Assurance

Verify:

- No duplicate navigation items.
- No duplicate records.
- No broken routes.
- No broken permissions.
- No fabricated dashboard metrics.
- No non-functional buttons.
- No horizontal overflow.
- No broken existing workflows.
- No unintended changes to financial or customer records.

Run the project's existing linting, type checking and relevant tests.

Fix errors introduced by the implementation.

---

# 16. SCOPE CONTROL — VERY IMPORTANT

For this task, focus on the CEO dashboard and its shared navigation architecture.

Do not attempt to redesign every management page in this implementation.

The next stages will be separate projects:

1. Enquiries overview and category pages.
2. Individual enquiry details.
3. Vehicle sourcing requests.
4. Quote requests.
5. Quotations overview and quotation editor.
6. Customer-facing quotation PDF and email.
7. Orders.
8. Payments.
9. Other operational modules.

However, the dashboard and sidebar must be designed so that these pages can be harmonised later without another major structural redesign.

Do not create placeholder pages pretending these future modules are complete.

Reuse the existing functional pages where they already exist.

---

# 17. FINAL INSTRUCTION — READ THE BRIEF AND REFERENCE AGAIN

Before implementation, read this entire prompt again and study the attached image.

Do not rush into coding.

Do not make assumptions about how Raptors works.

Do not invent missing functionality.

Do not simplify away important business distinctions.

Do not replace existing working systems unnecessarily.

The objective is to build a dashboard that genuinely fits Raptors Auto Group's business operations.

**The design must be premium. The architecture must be consistent. The data must be real. The workflows must remain intact.**

I want a CEO dashboard that feels deliberately designed for Raptors Auto Group, not a generic dashboard that could belong to any company.

Use your professional judgement to improve the result, but do not depart from the approved design direction or business requirements in this brief.