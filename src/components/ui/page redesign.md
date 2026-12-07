# RAPTORS AUTO GROUP — COMPLETE LUXURY VEHICLE DETAILS PAGE REDESIGN

## PRIMARY OBJECTIVE

Completely redesign the public vehicle details page of Raptors Auto Group:

`/inventory/[slug]`

The existing page is too basic, too sparse and visually underwhelming. It looks like a conventional vehicle inventory listing rather than the presentation of an exclusive luxury automobile.

I want a substantial visual and structural transformation.

The target experience should feel like a premium automotive brand website, comparable in presentation quality to Porsche, Bentley, Mercedes-Maybach and Rolls-Royce.

I have attached a visual inspiration image. **Study that image carefully before writing or modifying any code.**

The attached image is the primary visual reference for this task.

Your implementation should follow its:
- Overall page composition.
- Header and navigation proportions.
- Gallery-to-information layout.
- Image sizes and arrangement.
- Typography hierarchy.
- Spacing and section proportions.
- Vehicle pricing and enquiry panel.
- Statistics strip.
- Editorial overview layout.
- Features and specifications presentation.
- Shipping and documentation sections.
- Final dark quotation banner.
- Related vehicle cards.
- Overall premium, minimal automotive aesthetic.

Do not interpret the image as a general suggestion to create something similar. I want you to reproduce its visual direction and overall composition as accurately as possible while adapting it to the real Raptors website, its existing data and functionality.

The result must be a working implementation, not a static mockup.

IMPORTANT: The inspiration image contains illustrative vehicle photographs, specifications, prices and other sample information. These are visual examples only. Never copy sample values into the application. Use the actual records and photographs belonging to each vehicle.

The actual vehicle photographs already uploaded to Raptors must be used. Do not substitute the inspiration image's vehicle photographs, generate replacement vehicles or use unrelated stock imagery.

---

# PART 1 — NON-NEGOTIABLE BUSINESS AND TECHNICAL RULES

These rules must be respected throughout the implementation.

### Existing functionality must remain operational

Preserve:
- Existing public vehicle routes and slugs.
- Existing Supabase data and relationships.
- Existing vehicle inventory records.
- Existing vehicle availability and publication rules.
- Existing vehicle image storage and retrieval.
- Existing quotation modal and submission workflow.
- Existing "Send me the details" modal and submission workflow.
- Existing enquiry records and submission logic.
- Existing email notifications.
- Existing customer acknowledgement emails.
- Existing saved-vehicle functionality.
- Existing WhatsApp contact functionality, where configured.
- Existing vehicle destination and shipping quotation logic.
- Existing navigation and footer.
- Existing SEO and public vehicle discovery functionality.

Do not replace working functionality with fake frontend interactions.

Do not create new database tables, database columns, migrations, API endpoints or backend services for this redesign.

This is a frontend presentation and structural rebuild. Reuse the current application data and functionality.

You may reorganise frontend components, add presentation helpers and refactor frontend styling where necessary. Do not change backend business logic just to make the design work.

### VIN removal — mandatory

The VIN must be completely removed from the public vehicle details experience.

Remove the VIN from:
- The visible vehicle specifications.
- Vehicle identity sections.
- Any copy-to-clipboard controls.
- The public page HTML.
- Public page data passed to client components, where avoidable.
- Page metadata.
- Open Graph metadata.
- Vehicle JSON-LD and structured data.
- Any customer-facing modal or vehicle summary.
- Any public image captions or alt text.
- Any public vehicle detail response used exclusively by this page, if it unnecessarily exposes the VIN.

Do not mask it, truncate it, hide it with CSS or replace it with a partially visible VIN.

Do not expose it anywhere on the public page.

The underlying VIN must remain intact in the database and continue to be available to authorised internal staff systems where required.

This is strictly a public-facing removal.

Stock number may remain visible where it is already intended to be public. Never confuse the stock number with the VIN.

### Financial and dealership rules

- No online card payments.
- International wire transfer is the payment method.
- Never expose auction sources, supplier names, supplier links or wholesale prices.
- Never show internal acquisition costs.
- Never calculate import duties or taxes.
- Shipping costs must be confirmed through the quotation.
- Do not invent shipping rates.
- Do not create fake testimonials or customer reviews.
- Do not create fake scarcity indicators.
- Do not create countdown timers.
- Do not fabricate inspection reports, vehicle history reports or documentation.
- Only show documents explicitly marked public.
- Private title documents must never be made public.

---

# PART 2 — BRAND IDENTITY AND VISUAL DESIGN SYSTEM

Follow the existing Raptors Auto Group branding.

Use only this colour palette:

| Colour | Hex | Application |
|---|---|---|
| White | #FFFFFF | Main background |
| Platinum Light Grey | #E9EAEC | Soft section backgrounds |
| Crimson Red | #C62838 | Primary CTA and restrained accents |
| Metallic Slate | #68717B | Secondary text |
| Dark Charcoal | #24272B | Main text and dark banners |
| Metallic Silver Grey | #B7BCC2 | Secondary details and dividers |

Do not introduce additional brand colours.

Status indicators may use restrained semantic treatment where needed, provided they remain visually subtle and accessible.

### General appearance

The overall experience must be:

- Bright.
- Airy.
- Sophisticated.
- Editorial.
- Premium.
- Image-led.
- Minimal but informative.
- Elegant rather than decorative.

Avoid the appearance of a generic SaaS dashboard, an ordinary dealership listing or an e-commerce product template.

Do not place every section inside a large rounded card.

Use clean white surfaces, occasional platinum-grey backgrounds, hairline dividers and carefully controlled contrast.

Use approximately 6–10px border radii for smaller interactive elements. Avoid excessive rounded corners.

Use subtle borders instead of heavy drop shadows.

### Typography

Use the existing typography system where possible.

For body text and user interface elements, retain the project's established Plus Jakarta Sans / Inter typography.

Introduce a refined serif or elegant high-contrast display face for major headlines if the project already has a suitable font or it can be integrated cleanly.

The serif font should be used for:
- Vehicle title.
- Main editorial headline.
- Section headings.
- Price presentation.
- Final CTA vehicle name.

Use the clean sans-serif font for:
- Navigation.
- Buttons.
- Labels.
- Specifications.
- Supporting descriptions.
- Forms.

Use tabular numerals for prices and large vehicle statistics.

The typography must have a clear hierarchy. Avoid using the same font size and weight for every element.

### Layout and spacing

Use a consistent content width of approximately 1280px.

Use a flexible 12-column grid.

At desktop widths:
- Maintain generous horizontal margins.
- Use generous section spacing, generally around 80–112px vertically for major sections.
- Keep text line lengths readable.
- Allow photography to occupy substantial space.
- Align sections consistently.

The vehicle gallery should be the main visual focus.

Do not compress the content into a narrow central column.

---

# PART 3 — HEADER, NAVIGATION AND BREADCRUMBS

The page must use the existing Raptors Auto Group website header and navigation.

Do not create a completely separate branding or header system for this page.

Preserve:
- Raptors logo.
- Home navigation.
- Inventory navigation.
- Existing About, Services and Contact links.
- Saved vehicles indicator.
- Existing Get a Quote action.

Make sure the header feels consistent with the attached reference image.

Use a clean white header with a subtle bottom divider.

The active Inventory navigation item should have an elegant understated selected state.

Below the header, show a small breadcrumb:

Home → Inventory → Vehicle name

Breadcrumbs should use restrained typography and sufficient spacing.

Ensure breadcrumbs work correctly and do not expose internal identifiers or VIN information.

---

# PART 4 — TOP VEHICLE PRESENTATION

This is the most important part of the page.

Reproduce the attached image's main composition: a large image gallery on the left and an elegant vehicle information and pricing column on the right.

On desktop, target approximately:
- 65–67% width for the gallery.
- 33–35% width for the vehicle information panel.

The two columns should feel balanced and intentional.

Do not let the gallery become small or the information column excessively wide.

The first screen must make an immediate impression.

## 4.1 Vehicle image gallery

Build a large, premium photographic gallery.

The main image should occupy almost the entire gallery width and have a substantial landscape presentation.

On desktop, aim for a gallery hero height around 55–65vh, subject to the actual viewport and image proportions.

The gallery should include:

**Main image**
- Large vehicle photograph.
- Clean image presentation.
- Proper aspect ratio.
- High-quality rendering.
- Appropriate object positioning.
- No unnecessary overlays.
- Smooth transitions between images.

**Image counter**

Show an unobtrusive counter in the upper-left corner, such as:

`1 / 5`

This must use the actual number of available gallery images.

**Gallery navigation**
- Previous image button.
- Next image button.
- Fullscreen button.
- Thumbnail strip beneath the main image.
- Active thumbnail indication.
- Smooth transitions.

**Fullscreen viewer**

Clicking the fullscreen control or main image should open an immersive image viewer.

Include:
- Large image presentation.
- Previous and next controls.
- Close control.
- Image counter.
- Keyboard navigation.
- Escape key to close.
- Left/right arrow navigation.
- Mobile swipe navigation.
- Accessible focus handling.
- Proper body-scroll handling while open.

Do not make the gallery controls decorative. They must work.

**Thumbnail strip**

Display a beautiful horizontal thumbnail gallery immediately below the main photograph.

Use consistent image dimensions and crops.

The active thumbnail should have a restrained Crimson Red outline.

Clicking a thumbnail must change the main image.

If many images exist, allow horizontal scrolling without breaking the layout.

**Image loading**

Use the project's existing Next.js image configuration and `next/image` where appropriate.

Provide:
- A prioritised main/LCP image.
- Lazy loading for secondary photographs.
- Appropriate responsive image sizes.
- Blur placeholders where supported by the existing image pipeline.
- Stable image dimensions to prevent layout shift.
- Graceful loading and error states.

Do not display raw filenames as alternative text.

Generate meaningful alt text using available vehicle information and image category, for example:

"2026 Mercedes-Benz Mercedes-Maybach SL 680 exterior front three-quarter view"

Use actual image metadata where available.

Do not invent an image description that is not supported by its metadata or known category.

## 4.2 Gallery categories

If the existing image data supports categorisation, display an elegant category navigation above or below the gallery.

Possible categories:
- All.
- Exterior.
- Interior.
- Details.
- Engine.

Only show a category if there are actual images belonging to it.

Do not generate empty category tabs.

Do not guess categories from arbitrary filenames.

If the current data has no image categories, show the gallery without category filters rather than inventing them.

Documents must not be treated as ordinary vehicle photographs.

## 4.3 Handling different image counts

This is a reusable vehicle gallery.

It must work properly with:
- One image.
- Two images.
- Three images.
- Four images.
- Five or more images.

Do not create empty thumbnail slots.

Do not repeat the same image just to fill a gallery.

For only one image, show an excellent single-image composition.

For two to four photographs, use the available images intelligently.

For a larger collection, use the thumbnail navigation and appropriate horizontal scrolling.

Broken image URLs must never produce broken-image icons or ugly empty placeholders.

---

# PART 5 — VEHICLE TITLE, STATUS AND PRICE PANEL

Position a beautiful vehicle information panel alongside the gallery.

The panel must be properly aligned with the main photograph.

Use comfortable vertical spacing and restrained separators.

## 5.1 Vehicle display title

Build reusable frontend helpers for generating clean vehicle titles and subtitles.

The main display title should combine:

Year + Manufacturer/Model name.

Example:

**2026 Mercedes-Maybach SL 680**

The subtitle should contain the trim, edition or configuration where appropriate.

Example:

MONOGRAM SERIES — WHITE AMBIENCE

The helper must:
- Remove duplicate brand names.
- Avoid repeating the manufacturer unnecessarily.
- Clean malformed make/model strings.
- Remove redundant parentheses from public presentation.
- Avoid duplicate year values.
- Preserve meaningful trim and edition names.
- Never invent vehicle details.

The result must be based on the actual vehicle record.

Do not hardcode the Maybach title into the reusable component.

## 5.2 Status indicators

Show small, elegant status labels above the vehicle title.

Examples:
- Available.
- Export-ready.
- Clean title.

Display only statuses that are genuinely supported by the existing record or existing business rules.

Do not automatically label every vehicle Export-ready or Clean title.

Use restrained pill styling and small icons.

Avoid oversized or brightly coloured badges.

## 5.3 Price

Display the actual vehicle asking price prominently.

The price should:
- Be visually large.
- Use an elegant serif or refined display style.
- Use proper currency formatting.
- Use tabular numerals.
- Be easy to understand.

Where the price is in USD, display the USD amount correctly.

Do not invent prices or convert currencies.

Immediately beneath the price, include:

"Vehicle only. Shipping to your port is added in the quotation."

Use small, muted supporting text.

Do not imply shipping is included in the displayed vehicle price unless the actual record and existing business logic explicitly establish that.

## 5.4 Primary and secondary actions

Display two prominent actions:

PRIMARY:
**Get a Quote**

SECONDARY:
**Send Me the Details**

The primary action uses Crimson Red with white text.

The secondary action uses a white background, dark text and a subtle outline.

Both must use the existing quote and details workflows.

Do not create new form submission logic.

When the quotation modal opens, preserve all existing fields, validation, destination selection, form submission behaviour and success/error handling.

When the Send Me the Details modal opens, preserve its current functionality.

Restyle both modals to match the new design.

At the top of each modal, display a compact vehicle summary:
- Vehicle image.
- Vehicle display title.
- Asking price.

Do not display the VIN in any modal.

Keep the forms minimal, well-spaced, readable and professionally styled.

## 5.5 Additional actions

Below the two main buttons, present:

- Save Vehicle heart toggle.
- Chat on WhatsApp.

The Save Vehicle control must use existing saved-vehicle functionality, including its actual saved/unsaved state.

The WhatsApp action must use the configured business contact number and existing link behaviour.

Do not invent a WhatsApp number.

Make these controls understated, compact and attractive.

---

# PART 6 — STICKY VEHICLE ACTION BAR

Once a visitor scrolls past the main hero presentation, display a slim sticky vehicle action bar below or integrated with the existing site navigation.

This bar should not be visible unnecessarily at the top of the page.

It should appear only after the original vehicle introduction has scrolled out of view.

Include:
- Short vehicle title.
- Vehicle price.
- Get a Quote button.

The sticky bar should:
- Have a white or subtly translucent background.
- Use a thin bottom divider.
- Maintain a compact height.
- Avoid covering page content.
- Transition in smoothly.
- Work on desktop and mobile.
- Respect the website's existing navigation layout.

On mobile, avoid creating two competing sticky bars.

The mobile bottom action bar described later should replace the desktop-style action bar where appropriate.

---

# PART 7 — KEY VEHICLE STATISTICS STRIP

Immediately beneath the main hero and vehicle presentation, create the horizontal statistics strip shown in the inspiration image.

This should visually separate the hero area from the rest of the vehicle presentation.

Display approximately four to six useful statistics depending on available information.

Examples:
- Mileage.
- Engine.
- Horsepower.
- Transmission.
- Drivetrain.
- Year.

Use the actual vehicle data.

Do not hardcode the sample values from the inspiration image.

Do not display empty statistics.

Do not fabricate horsepower, engine details, transmission or drivetrain information.

### Visual design

Each statistic should contain:
- Small, refined outline icon.
- Large numerical or textual value.
- Small uppercase or muted label.

For example:

1,250 mi
MILEAGE

630 hp
POWER

V12
ENGINE

AUTOMATIC
TRANSMISSION

Use:
- Large, readable values.
- Tabular numerals.
- Thin vertical separators.
- Clean alignment.
- Generous horizontal spacing.

Use a subtle platinum-grey background where it matches the reference.

On mobile, this strip should become a clean two-column or horizontally scrollable layout without clipping.

Optional: add a subtle count-up or reveal animation when the strip enters the viewport. Do not make values jump or delay important content.

Respect reduced-motion preferences.

---

# PART 8 — EDITORIAL VEHICLE OVERVIEW AND HIGHLIGHTS

Recreate the overview section shown in the attached design.

This should not look like a generic text card.

Use an editorial multi-column layout.

The recommended desktop composition is:

- Left: Editorial heading and vehicle description.
- Centre: Highlights panel.
- Right: Supporting vehicle photographs.

## 8.1 Editorial introduction

Use a large refined serif heading.

Example:

"An exceptional expression of luxury."

This type of headline may be used as a design treatment, provided the wording is appropriate for the actual vehicle.

It must not make unsupported technical or condition claims.

Below the headline, include a short restrained Crimson Red divider or accent.

Then display the existing vehicle description.

Use:
- Good line height.
- Comfortable reading width.
- Excellent paragraph spacing.
- Professional typography.
- Appropriate contrast.

If the existing description is long, present it elegantly without overwhelming the page.

If there is no description, do not fabricate one.

Hide the entire empty overview section if no meaningful overview content exists.

## 8.2 Highlights panel

Beside the main description, display a compact Highlights panel.

This should use subtle platinum styling, restrained borders and an elegant section title.

Show a selection of the most meaningful vehicle features.

Use small Crimson Red check icons for emphasis.

Only display highlights supported by:
- Existing vehicle features.
- Actual structured vehicle details.
- Existing vehicle description.

Do not make up features.

Do not duplicate every single specification.

Limit the initial presentation to approximately four to six highlights.

## 8.3 Supporting vehicle photographs

Display two additional vehicle photographs where available.

Examples:
- Interior seating.
- Exterior rear.
- Dashboard.
- Engine.

Use the actual photos assigned to the vehicle.

Do not repeat the same image if other photographs are available.

Use elegant image crops and appropriate proportions.

On smaller screens, move these photographs into a clean responsive grid.

---

# PART 9 — COLOUR AND FINISH

Create a dedicated Colour & Finish presentation.

This is an important luxury automotive detail.

Show exterior and interior colours in a refined horizontal arrangement.

Each colour presentation should include:
- Circular colour swatch.
- Actual colour name.
- Exterior or Interior label.

Examples of presentation only:
- Moonlight White Magno — Exterior.
- Crystal White Nappa — Interior.
- Obsidian Black Metallic — Exterior.

Use the actual colour names stored in the vehicle record.

### Swatch mapping

Implement a small reusable colour mapping helper.

It should map recognised colour descriptions to appropriate approximate visual swatches.

Examples:
- White → white.
- Black → dark charcoal.
- Silver → metallic silver.
- Grey → metallic grey.
- Red → crimson.
- Blue → subdued blue-like representation only where appropriate.
- Beige → warm neutral.
- Brown → brown.
- Green → green.

Use a neutral platinum or grey fallback for unrecognised colours.

Do not invent a specific paint colour based on the photograph.

The actual text colour name must always remain visible so the swatch is not the only means of identifying the finish.

If neither exterior nor interior colour is recorded, hide the section.

---

# PART 10 — FEATURES PRESENTATION

Rebuild the existing feature list entirely.

Do not use an ordinary long bullet list.

The attached inspiration shows a clean horizontal feature presentation with icons, typography and subtle separators.

Follow that direction.

Group features into logical categories, where the actual data supports them:

1. Performance & Engineering.
2. Chassis & Driving.
3. Exterior.
4. Interior.
5. Comfort & Technology.

Implement reusable frontend feature-grouping helpers.

Use existing structured features and descriptions.

Only group features using sensible keyword or known category mappings.

Do not invent missing equipment.

Do not lose features that cannot be categorised. Place them in a suitable general category if available.

### Visual presentation

Each feature should display:
- A small, tasteful outline icon.
- Feature name.
- Clear visual separation from neighbouring features.

Use multiple columns.

Maintain consistent icon sizing and alignment.

Use a restrained visual system, with dark text and subtle grey dividers.

Do not surround every feature with a large card.

### Show all interaction

Initially present a manageable selection of features.

If a vehicle has more than eight features, show an attractive "Show all" control.

Clicking it expands the remaining features.

Provide a corresponding "Show less" action.

Ensure the layout expands naturally without overlaying other content.

The feature section should disappear entirely when no meaningful features exist.

---

# PART 11 — SPECIFICATIONS

Create an elegant Specifications section.

Use the attached image as the reference for its compact, structured presentation.

Use tabs or an accessible accordion for:

1. Vehicle Identity.
2. Performance.
3. Condition & Records.

The active tab should use a restrained Crimson Red underline or accent.

Display specifications as two-column groups.

Each specification row should have:
- Label.
- Value.
- Subtle divider.

Use a clean, readable layout without excessive cards or backgrounds.

### Vehicle Identity

Include only available and appropriate public fields, for example:
- Year.
- Make.
- Model.
- Trim.
- Body style.
- Exterior colour.
- Interior colour.
- Public stock reference where permitted.

### Performance

Include available information:
- Engine.
- Engine displacement.
- Horsepower.
- Torque.
- Transmission.
- Drivetrain.
- Fuel type.

### Condition & Records

Include appropriate public information:
- Mileage.
- Condition.
- Title status.
- Location.
- Availability.
- Export status.
- Public documentation availability.

Do not repeat information unnecessarily if it is already clearly visible in the statistics strip.

Do not display empty rows.

Do not display the VIN under any circumstances.

Do not include a VIN copy button.

Where a stock reference is publicly available, a copy button may be provided.

Clipboard interactions must work correctly and provide a subtle success indication.

Do not render internal IDs, database identifiers or private inventory fields.

On mobile, stack the columns cleanly.

Ensure tabs and accordions are keyboard accessible.

---

# PART 12 — SHIPPING & EXPORT

Build a polished Shipping & Export section.

Refer to the attached image for the visual layout.

This should look like a professional vehicle export service presentation, not a shipping calculator.

The section may sit beside or below the specifications section depending on available screen width.

### Destination selector

Where existing destination functionality supports it, show:

**Select your destination**

First selector:
Country.

Second selector:
Port.

The port selector should respond to the selected country using the existing destination data and behaviour.

Do not invent countries, ports or shipping routes.

Do not claim to have calculated a rate.

After a valid destination selection, display:

"Rate on request. We confirm in your quotation."

Make this result visually clear in a subtle platinum-grey information panel.

If no shipping destination data is currently available, provide a clean explanation and direct the customer to request a quotation.

Do not build a new shipping pricing engine.

Do not add shipping fees to the vehicle price.

Do not display estimated import duties, taxes or customs charges.

Shipping costs and arrangements are confirmed during the quotation process.

### How buying from Raptors works

Display a short four-step visual process:

**01 — Quote**
Request a quotation for your selected vehicle and destination.

**02 — Wire Payment**
Payment is arranged through international bank wire transfer.

**03 — Port Shipping**
The vehicle shipping arrangements are confirmed.

**04 — Delivery Tracking**
The customer receives relevant delivery updates and tracking information.

Design these as elegant connected steps with small icons or numbers.

Use fine dividers.

Avoid oversized colourful cards.

The process must never suggest that the customer can pay online by card.

### Buying guide

Provide a link labelled:

"How buying from Raptors works"

Connect it to the existing relevant page or route, if one exists.

Do not create a broken link or invent a route.

---

# PART 13 — DOCUMENTS & TRUST

Create the Documents & Trust section shown in the inspiration image.

The visual should consist of elegant document cards and a separate trust-information area.

### Public documents

Show only documents that are actually marked public in the existing system.

Possible document categories include:
- Inspection.
- History report.
- Vehicle photographs.
- Export documents.

These are examples of possible categories, not proof that any particular document exists.

For public documents:
- Use a suitable document icon or preview.
- Display a clear document title.
- Allow the existing authorised public download or viewing behaviour.
- Preserve current security restrictions.

For private documents:
- Never expose the file or a private storage URL.
- Never render document previews.
- Never bypass signed URL or access controls.

Where an existing vehicle record or document workflow explicitly indicates a document is available to be shared after an agreement, an understated locked card may say:

"Shared after sale is agreed."

Do not use locked cards to imply that a document exists when there is no supporting record or established dealership process.

Do not show private title copies.

If there are no public documents and no legitimate private-document availability indicators, keep the trust presentation but omit fabricated document cards.

### Trust information

Show a restrained set of dealership information and buying guidance.

Potential items:
- US Registered Dealership.
- Vehicle Inspection.
- International Wire Payment.
- No Pressure.
- No Deadline.

Use these only where they represent accurate dealership information or actual vehicle-level facts.

Important:
"Vehicle Inspected" must be displayed as a vehicle-specific claim only when the actual record supports it.

Do not imply that all vehicles have been independently inspected when this is not confirmed.

The payment guidance must clearly reflect international wire payment only.

No fake trust badges, ratings, certification marks or accreditation logos.

---

# PART 14 — FINAL VEHICLE QUOTATION BANNER

Immediately before Related Vehicles, create a strong full-width dark banner.

This is an important visual element from the attached design.

Use Dark Charcoal #24272B.

Include:
- Large vehicle display title.
- Asking price.
- Short restrained brand-oriented supporting phrase.
- Get a Quote CTA.

Where an actual vehicle photograph or existing image asset can be used tastefully in the background or as a side visual, do so without sacrificing text readability.

Do not use artificial vehicle imagery.

The CTA should use Raptors Crimson Red.

Example composition:

2026 Mercedes-Maybach SL 680

$238,000

Luxury Without Compromise

[ GET A QUOTE ]

The example is for layout only. Always use the actual vehicle title and price.

Clicking Get a Quote must open the existing quotation workflow.

Give the banner enough vertical space to feel substantial but not excessive.

On mobile, stack its content and button elegantly.

---

# PART 15 — RELATED VEHICLES

Create a premium image-led Related Vehicles section.

Suggested heading:

"You May Also Like"

Provide a secondary link to the available inventory collection.

The related vehicles must come from real published inventory records.

Never hardcode examples.

### Vehicle cards

Each card should display:
- Large vehicle photograph.
- Year.
- Manufacturer.
- Model.
- Price.
- Mileage, if available.
- Vehicle location, if public.
- Export-ready status, only if supported.
- Save/heart action.

Use the existing vehicle card data and navigation.

Cards should have:
- Consistent image ratios.
- High-quality photographs.
- Clean typography.
- Subtle image hover zoom.
- Refined borders.
- Proper spacing.
- Attractive price presentation.

Avoid excessive shadows and unnecessary decorative elements.

Do not expose auction information, supplier data, internal stock fields or VINs.

### Responsive layout

Desktop:
- Approximately four cards across where the viewport permits.

Tablet:
- Two or three balanced columns.

Mobile:
- Horizontal scrolling carousel or a carefully designed horizontal card list.

Do not let mobile cards become excessively narrow.

Maintain smooth touch scrolling.

Make sure the current vehicle does not appear as a related vehicle.

---

# PART 16 — MOBILE STICKY ACTION BAR

On mobile, create a fixed bottom enquiry bar.

It should contain:
- Vehicle price.
- Get a Quote button.

Optionally include a compact secondary details action if it can be accommodated without overcrowding.

The bar must:
- Respect safe-area insets.
- Never cover important content.
- Have sufficient bottom padding.
- Work on small screens, including 360px width.
- Use the existing quotation workflow.
- Remain visually consistent with Raptors branding.

The bar should appear in a controlled way and should not interfere with the main navigation or modals.

Make sure the final page content includes enough bottom spacing so it can be fully read above the fixed bar.

---

# PART 17 — PAGE FOOTER

Preserve the existing website footer.

Make sure the redesigned page transitions naturally into the footer.

Do not create a second footer.

Preserve existing:
- Logo.
- Inventory link.
- About link.
- Services link.
- Contact link.
- Social links.
- Copyright information.

Maintain visual consistency with the rest of the website.

---

# PART 18 — RESPONSIVE DESIGN

The design must be implemented mobile-first and carefully adapted to the following viewport widths:

- 360px.
- 390px.
- 430px.
- 768px.
- 1024px.
- 1280px.
- 1440px.

### Desktop

Follow the attached reference closely.

The page should include:
- Full navigation header.
- Breadcrumb.
- Large two-column gallery and quotation presentation.
- Horizontal statistics strip.
- Editorial overview.
- Highlights and supporting photography.
- Colour and features section.
- Specifications and shipping.
- Documents and trust.
- Final dark quotation banner.
- Related vehicles.
- Footer.

### Tablet

Reorganise the content intelligently.

Do not simply shrink the desktop layout.

Where necessary:
- Stack the vehicle summary below the gallery.
- Reduce gallery dimensions carefully.
- Reorganise statistics into two or three columns.
- Stack specifications and shipping.
- Use balanced supporting image layouts.

### Mobile

The page must feel intentionally designed for mobile, not like a compressed desktop page.

Requirements:
- Responsive header.
- Proper breadcrumb wrapping.
- Large vehicle photograph.
- Touch-friendly thumbnail strip.
- Simple gallery controls.
- Clear vehicle title.
- Readable price.
- Full-width quotation CTA.
- Compact secondary details action.
- Properly spaced statistics.
- Clean editorial description.
- Highlights that do not overflow.
- Beautiful colour swatches.
- Responsive feature grid.
- Readable specification rows.
- Stacked shipping and export section.
- Proper document cards.
- Dark final CTA.
- Horizontally scrollable related vehicles.
- Fixed bottom enquiry bar.

No horizontal page overflow.

No clipped text.

No overlapping navigation.

No controls smaller than an appropriate touch target.

---

# PART 19 — ANIMATIONS AND INTERACTION QUALITY

Keep motion elegant and restrained.

Use the existing animation library if one is already installed.

If Framer Motion is already used by the project, it may be used for appropriate transitions.

Do not add a new animation dependency unnecessarily.

Appropriate motion includes:
- Gallery image fade transitions.
- Thumbnail active-state transitions.
- Subtle image zoom on hover.
- Small section reveal effects.
- Smooth sticky bar appearance.
- Button hover and active states.
- Smooth expansion of the feature list.
- Subtle modal opening and closing.

Motion should generally be within 200–600ms.

Do not make the page feel like a presentation with excessive animation.

Respect `prefers-reduced-motion`.

Do not use animations that delay the presentation of important information.

---

# PART 20 — SEO AND PUBLIC DATA PROTECTION

Preserve and improve existing vehicle SEO.

For each vehicle, generate clean and accurate:
- Page title.
- Meta description.
- Canonical URL.
- Open Graph title.
- Open Graph description.
- Open Graph image using the actual vehicle hero photograph.

Implement appropriate Vehicle or Car structured data with an Offer where supported by actual data.

Only include verified public fields.

Do not include:
- VIN.
- Internal database IDs.
- Supplier references.
- Auction information.
- Wholesale prices.
- Private storage URLs.
- Internal documents.
- Private staff information.

Do not manufacture ratings, reviews, price availability or delivery promises.

Check that structured data is valid and does not introduce unsupported claims.

The vehicle page must remain indexable under its existing public slug.

Avoid duplicate canonical URLs and duplicated metadata.

---

# PART 21 — REUSABLE FRONTEND HELPERS AND COMPONENTS

Implement clean reusable frontend components rather than placing the entire redesign inside one enormous page component.

Use the existing project naming conventions and folder structure.

Where appropriate, separate the presentation into components such as:

1. VehicleDetailsHeader.
2. VehicleBreadcrumb.
3. VehicleGallery.
4. VehicleGalleryLightbox.
5. VehicleSummaryPanel.
6. VehicleStatusIndicators.
7. VehicleStickyBar.
8. VehicleStatsStrip.
9. VehicleOverview.
10. VehicleHighlights.
11. VehicleSupportingGallery.
12. VehicleColourFinish.
13. VehicleFeatures.
14. VehicleSpecifications.
15. VehicleShippingExport.
16. VehicleDocumentsTrust.
17. VehicleFinalCTA.
18. RelatedVehicles.
19. MobileVehicleActionBar.

These are suggested component boundaries. Reuse existing components when they already perform the required function.

Create shared helpers for:

**displayTitle**
Generate a polished year + make/model display title.

**subtitle**
Clean and present trim, edition and configuration without duplication.

**feature grouping**
Group actual available features into appropriate visual categories.

**stat extraction**
Extract useful public vehicle metrics from the existing record.

**colour swatches**
Convert recognised colour descriptions into visual swatches.

**vehicle formatting**
Format prices, mileage, engine values and other specifications consistently.

Keep helpers type-safe.

Use the existing vehicle types and validation rules.

Avoid introducing `any` types unnecessarily.

Do not duplicate the backend vehicle data model in a way that creates conflicting representations.

Missing data must result in hidden or gracefully omitted blocks, not fake values.

---

# PART 22 — ACCESSIBILITY

Ensure that:
- All interactive controls are keyboard operable.
- Buttons have meaningful accessible labels.
- Gallery images have meaningful alt text.
- Modals manage focus correctly.
- Dialogs can be closed with Escape.
- Tabs have correct accessible roles.
- Accordion controls expose their state.
- Colour information is not communicated through colour alone.
- Text contrast meets WCAG AA wherever practical.
- Focus indicators are visible.
- Reduced-motion preferences are respected.
- Screen readers receive meaningful information.

Do not use clickable non-semantic elements when a button or link is appropriate.

---

# PART 23 — IMPLEMENTATION WORKFLOW

Do not begin by immediately changing random CSS files.

First inspect the project.

Understand:
- The existing `/inventory/[slug]` route.
- The page's current layout and component hierarchy.
- The public vehicle data query.
- The image data structure.
- Existing vehicle types.
- Existing saved-vehicle behaviour.
- Existing quote modal.
- Existing Send Me the Details modal.
- Existing shipping and destination handling.
- Existing related vehicle query.
- Existing SEO and structured data.
- Existing global styles and design tokens.
- Existing responsive breakpoints.
- Existing navigation and footer.

Then implement the complete redesign in the existing architecture.

Do not stop after creating an implementation plan.

Do not deliver only a screenshot, concept or static mockup.

Do not leave important sections as placeholders.

Implement the real working page.

Do not change unrelated pages or administrative functionality.

If an existing component is already functional, preserve its logic and update its presentation rather than replacing its functionality.

---

# PART 24 — REQUIRED TESTING AND VISUAL QUALITY ASSURANCE

After implementation, run the application locally.

Use the actual Maybach vehicle route as the primary test page:

`/inventory/2026-mercedes-benz-mercedes-maybach-sl-680-ra-0401`

Test it with the actual vehicle record and its real stored photographs.

Also test at least one other vehicle with a different body type or different image count.

The purpose is to confirm that this is a reusable vehicle template, not a page designed exclusively for the Maybach.

### Visual testing

Inspect at:
- 360px.
- 390px.
- 768px.
- 1024px.
- 1440px.

Use the existing browser-testing or Playwright tooling where available.

Capture desktop and mobile screenshots.

Compare the result directly against the attached inspiration image.

Pay particular attention to:
- Gallery dimensions.
- Gallery-to-summary proportions.
- Main title typography.
- Price position and size.
- Spacing between sections.
- Statistics strip.
- Overview composition.
- Highlights panel.
- Feature grouping.
- Specifications layout.
- Shipping section.
- Document cards.
- Dark CTA banner.
- Related vehicle cards.
- Mobile sticky action bar.

Fix any visual problems found.

### Functional testing

Test:
- Gallery navigation.
- Thumbnail selection.
- Fullscreen viewer.
- Keyboard navigation.
- Mobile gallery interaction.
- Get a Quote.
- Send Me the Details.
- Quote submission where test credentials and services permit.
- Details submission where test credentials and services permit.
- Saved vehicle functionality.
- WhatsApp link.
- Shipping country and port selectors.
- Related vehicle navigation.
- Feature Show all / Show less.
- Sticky vehicle action bar.
- Mobile bottom action bar.

Do not claim a submission flow is verified if authentication, email services or external dependencies prevent it from being tested.

Clearly distinguish a completed visual implementation from an externally blocked end-to-end test.

### Security and data checks

Verify that the VIN is absent from the public vehicle page.

Check:
- Rendered page content.
- Page source / DOM.
- Publicly delivered page data where inspectable.
- Metadata.
- JSON-LD.
- Open Graph metadata.
- Customer-facing modals.
- Clipboard controls.

Also verify that no supplier or auction information is exposed and that private documents remain private.

### Production checks

Run the relevant:
- Lint command.
- Type-check command.
- Production build.

Resolve errors introduced by the redesign.

Do not disable existing tests or weaken validation just to get a successful result.

---

# FINAL ACCEPTANCE CRITERIA

I will consider this work complete only when the following are achieved:

1. The vehicle details page has been substantially redesigned.
2. The result closely follows the attached visual inspiration image.
3. The first screen looks like a genuine premium automotive showroom.
4. The vehicle gallery is large, attractive and fully functional.
5. The title and price presentation look premium.
6. The page has a well-designed statistics strip.
7. The overview and highlights are beautifully presented.
8. Colour and finish are presented visually.
9. Vehicle features are grouped and properly displayed.
10. Specifications are organised and readable.
11. Shipping and export are professionally presented without invented rates or duties.
12. Documents and trust information respect actual availability and privacy.
13. The final dark quotation banner is implemented.
14. Related vehicles are attractive, image-led and dynamic.
15. Desktop and mobile layouts are properly designed.
16. The existing quotation process still works.
17. The existing Send Me the Details process still works.
18. Saved vehicles and WhatsApp functionality remain operational.
19. VIN is completely absent from the public experience.
20. No backend migrations or unnecessary backend changes have been introduced.
21. Production build and relevant checks pass.
22. Actual browser screenshots have been inspected and visual problems corrected.

## FINAL INSTRUCTION

**Treat the attached image as the visual specification for this redesign.**

I am not asking for a generic improvement, a modest facelift or a collection of additional cards.

I want the vehicle details page to look and feel like the attached design.

The page must communicate luxury, exclusivity, confidence and professionalism from the moment a visitor opens it.

Take particular care with the proportions, photographs, typography, spacing and overall composition. Those are what make the reference design look exceptional.

Implement the complete working experience using Raptors' real vehicle data and existing workflows.

Do not hardcode the sample vehicle content.

Do not introduce fake information.

Do not expose private information.

Do not stop at a proposal.

**Build it, test it, inspect it visually and finish the actual implementation.**

At completion, provide:
- A summary of the changes.
- The components created or modified.
- The VIN-removal verification.
- The quote and details workflow test results.
- The responsive screenshots and tested viewport sizes.
- Lint, type-check and production build results.
- Any outstanding issues or external blockers.
:::