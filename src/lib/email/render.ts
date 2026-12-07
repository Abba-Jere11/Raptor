import type { EmailTemplate } from "@/lib/db/types";
import { BRAND_LOGOS } from "@/lib/brand";

export type MergeValues = Record<string, string | null | undefined>;

export type RenderedEmail = { subject: string; html: string; text: string; missing: string[] };

export type VehicleEmailImage = {
  url: string;
  alt: string | null;
  width?: number;
  height?: number;
};

/** Fields each starter template may use. Shown in the editor; unknown fields render empty and are reported. */
export const MERGE_FIELDS: Record<string, string[]> = {
  enquiry_received: ["customer_name", "reference", "vehicle_title", "preferred_contact"],
  information_request: ["customer_name", "reference", "vehicle_title"],
  staff_new_enquiry: ["reference", "enquiry_kind", "vehicle_title", "customer_name"],
  quotation_sent: ["customer_name", "quote_number", "vehicle_title", "destination", "quote_total", "valid_until"],
  order_confirmation: ["customer_name", "order_reference", "quote_number", "vehicle_title", "vehicle_reference"],
  order_status_update: ["customer_name", "order_reference", "update_message", "order_status", "vehicle_title", "vehicle_reference"],
};

/** Sample values for previews and test sends. Labelled so nobody mistakes them for a real customer. */
export const SAMPLE_VALUES: MergeValues = {
  customer_name: "Alexander Johnson",
  reference: "ENQ-2024-001",
  vehicle_title: "2024 Mercedes-Benz G63 AMG",
  preferred_contact: "email",
  enquiry_kind: "vehicle inquiry",
  quote_number: "Q-2024-001",
  destination: "Dubai, UAE",
  quote_total: "$285,000",
  valid_until: "31 December 2024",
};

const FIELD = /\{\{\s*([a-z_]+)\s*\}\}/g;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Replaces {{field}} with its value. Values are plain text; the caller escapes for HTML. */
export function mergeText(text: string, values: MergeValues, missing?: Set<string>): string {
  return text.replace(FIELD, (_, key: string) => {
    const value = values[key];
    if (value === undefined || value === null || value === "") {
      missing?.add(key);
      return "";
    }
    return value;
  });
}

type Layout = Pick<EmailTemplate, "subject" | "eyebrow" | "heading" | "body" | "button_label">;

export function renderEmail(
  template: Layout,
  values: MergeValues,
  options: {
    siteUrl: string;
    buttonUrl?: string | null;
    footer?: string | null;
    vehicleGalleryImages?: VehicleEmailImage[];
    paymentDetails?: Record<string, string>;
  },
): RenderedEmail {
  const missing = new Set<string>();
  const subject = mergeText(template.subject, values, missing).replace(/\s+/g, " ").trim();
  const heading = mergeText(template.heading, values, missing);
  const eyebrow = template.eyebrow ? mergeText(template.eyebrow, values, missing) : "";
  const paragraphs = mergeText(template.body, values, missing)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const button = template.button_label && options.buttonUrl ? { label: template.button_label, url: options.buttonUrl } : null;
  const footer = options.footer ?? "Your Raptors contact: reply to this email.";

  const siteUrl = options.siteUrl.replace(/\/$/, "");
  const logo = `${siteUrl}${BRAND_LOGOS.onLight}`;
  const footerLogo = `${siteUrl}${BRAND_LOGOS.onDark}`;
  const vehicleImage = values.vehicle_image_url?.trim() || null;
  const heroImage = vehicleImage ?? `${siteUrl}/email/enquiry-hero.jpg`;
  const vehicleImages = (options.vehicleGalleryImages ?? []).slice(0, 2);
  const vehicleTitle = values.vehicle_title?.trim() || "";
  const vehicleDetails = [
    values.vehicle_reference ? `Reference: ${values.vehicle_reference}` : null,
    values.vehicle_price
      ? `Price: ${/USD$/i.test(values.vehicle_price) ? values.vehicle_price : `${values.vehicle_price} USD`}`
      : null,
    values.vehicle_status ? `Status: ${values.vehicle_status}` : null,
  ].filter((detail): detail is string => Boolean(detail));
  const vehiclePhoto = vehicleImage
    ? `<img src="${escapeHtml(vehicleImage)}" alt="${escapeHtml(vehicleTitle || "Vehicle photograph")}" width="568" style="display:block;width:100%;max-width:100%;height:auto;border:0;" />`
    : "";
  const linkedVehiclePhoto = values.vehicle_url
    ? `<a href="${escapeHtml(values.vehicle_url)}" style="display:block;text-decoration:none;">${vehiclePhoto}</a>`
    : vehiclePhoto;
  const dateString = new Date().toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(subject)}</title>
<style>
  body { margin: 0; padding: 0; font-family: "Plus Jakarta Sans", Arial, sans-serif; background-color: #f5f5f5; }
  table { border-collapse: collapse; border-spacing: 0; }
  td { padding: 0; }
  img { display: block; border: 0; }
  a { color: #C62838; text-decoration: none; }
  .container { max-width: 640px; margin: 0 auto; background: white; }
</style>
</head>
<body style="margin:0;padding:20px 0;background:#f5f5f5;font-family:'Plus Jakarta Sans',Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 auto;max-width:640px;">
<tr><td style="background:white;">

<!-- HEADER -->
<table width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid #e9eaec;">
<tr><td style="padding:20px 36px;">
<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td style="vertical-align:middle;width:200px;">
<img src="${escapeHtml(logo)}" alt="Raptors Auto Group" style="width:190px;height:auto;display:block;" />
</td>
<td style="width:1px;background:#C62838;height:60px;vertical-align:middle;"></td>
<td style="padding-left:15px;vertical-align:middle;">
<div style="font-size:11px;font-weight:600;color:#181B20;letter-spacing:0.5px;line-height:1.4;">
PREMIUM CARS.<br/>TRUSTED PARTNER.
</div>
</td>
</tr>
</table>
</td></tr>
</table>

<!-- HERO SECTION -->
<table width="100%" cellpadding="0" cellspacing="0" style="height:240px;background-image:url('${escapeHtml(heroImage)}');background-size:cover;background-position:center;background-repeat:no-repeat;">
<tr><td height="240" background="${escapeHtml(heroImage)}" style="height:240px;background-color:#181B20;background-image:url('${escapeHtml(heroImage)}');background-size:cover;background-position:center;background-repeat:no-repeat;">
<!--[if gte mso 9]>
<v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:640px;height:240px;">
<v:fill type="frame" src="${escapeHtml(heroImage)}" color="#181B20" />
<v:textbox inset="0,0,0,0">
<![endif]-->
<div style="background:linear-gradient(to right, rgba(24,27,32,0.72), rgba(24,27,32,0.08));">
<table width="100%" height="240" cellpadding="0" cellspacing="0">
<tr><td style="padding:40px 36px;vertical-align:middle;height:240px;">
<div style="font-size:36px;font-weight:300;color:#ffffff;line-height:1.1;margin:0;">
Thank you for
</div>
<div style="font-size:36px;font-weight:700;color:#C62838;line-height:1.1;margin:5px 0 12px;">
your enquiry!
</div>
<div style="font-size:13px;color:#ffffff;line-height:1.5;">
We're here to help you find<br/>the perfect vehicle.
</div>
</td></tr>
</table>
</div>
<!--[if gte mso 9]>
</v:textbox>
</v:rect>
<![endif]-->
</td></tr>
</table>

<!-- MAIN MESSAGE -->
<table width="100%" cellpadding="0" cellspacing="0" bgcolor="white">
<tr><td style="padding:40px 36px;">
<div style="font-size:15px;color:#171A20;line-height:1.6;margin-bottom:20px;">
Hello <span style="font-weight:600;">${escapeHtml(values.customer_name || "Valued Customer")}</span>,
</div>
${paragraphs
  .map((p) => `<div style="font-size:14px;color:#171A20;line-height:1.6;margin-bottom:15px;">${escapeHtml(p).replace(/\n/g, "<br>")}</div>`)
  .join("\n")}
${
  button
    ? `<div style="text-align:center;margin-top:30px;"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#C62838;color:white;padding:14px 32px;text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;letter-spacing:0.3px;">${escapeHtml(button.label)} →</a></div>`
    : ""
}
</td></tr>
</table>

${vehicleImage || vehicleTitle || vehicleDetails.length ? `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#F1F2F4">
<tr><td style="padding:24px 36px;background:#F1F2F4;">
${vehicleImage ? linkedVehiclePhoto : ""}
${vehicleTitle ? `<p style="margin:12px 0 0;font-size:16px;font-weight:600;color:#171A20;">${escapeHtml(vehicleTitle)}</p>` : ""}
${vehicleDetails.length ? `<p style="margin:6px 0 0;font-size:12px;line-height:1.6;color:#68717B;">${vehicleDetails.map(escapeHtml).join("<br>")}</p>` : ""}
${vehicleImages.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;"><tr>${vehicleImages.map((image) => `<td width="${Math.floor(100 / vehicleImages.length)}%" style="padding-right:8px;vertical-align:top;"><img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt || vehicleTitle || "Vehicle photograph")}" width="100%" style="display:block;width:100%;max-width:100%;height:auto;border:0;" /></td>`).join("")}</tr></table>` : ""}
</td></tr>
</table>` : ""}

${options.paymentDetails ? `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#F1F2F4">
<tr><td style="padding:20px 36px;background:#F1F2F4;font-size:13px;line-height:1.6;color:#171A20;">
<strong>Payment information</strong><br>
${Object.entries(options.paymentDetails).filter(([, value]) => value).map(([label, value]) => `${escapeHtml(label.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()))}: ${escapeHtml(value)}`).join("<br>")}
</td></tr>
</table>` : ""}

<!-- ENQUIRY DETAILS -->
<table width="100%" cellpadding="0" cellspacing="0" bgcolor="#F0F1F3">
<tr><td style="padding:30px 36px;background:#F0F1F3;">
<div style="font-size:12px;font-weight:700;color:#181B20;letter-spacing:1px;margin-bottom:24px;">
YOUR ENQUIRY DETAILS
</div>
<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td style="width:33.33%;padding-right:12px;vertical-align:top;">
<div style="font-size:11px;color:#666;letter-spacing:0.5px;margin-bottom:6px;">📅 DATE SUBMITTED</div>
<div style="font-size:13px;font-weight:600;color:#171A20;">${dateString}</div>
</td>
<td style="width:33.33%;padding:0 12px;vertical-align:top;">
<div style="font-size:11px;color:#666;letter-spacing:0.5px;margin-bottom:6px;">✉️ ENQUIRY TYPE</div>
<div style="font-size:13px;font-weight:600;color:#171A20;">${escapeHtml(values.enquiry_kind || "General Inquiry")}</div>
</td>
<td style="width:33.33%;padding-left:12px;vertical-align:top;">
<div style="font-size:11px;color:#666;letter-spacing:0.5px;margin-bottom:6px;">🎧 SUPPORT CONTACT</div>
<div style="font-size:13px;font-weight:600;color:#171A20;"><a href="mailto:support@raptorsautogroup.com" style="color:#C62838;">Get in Touch</a></div>
</td>
</tr>
</table>
</td></tr>
</table>

<!-- FOOTER -->
<table width="100%" cellpadding="0" cellspacing="0" bgcolor="#181B20" style="background:#181B20;color:white;">
<tr><td style="padding:30px 36px;">
<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td style="width:220px;vertical-align:top;padding-bottom:20px;">
<img src="${escapeHtml(footerLogo)}" alt="Raptors Auto Group" width="180" style="display:block;width:180px;max-width:100%;height:auto;border:0;margin-bottom:8px;" />
<div style="font-size:10px;font-weight:700;color:white;letter-spacing:0.5px;">RAPTORS AUTO GROUP</div>
</td>
<td style="width:1px;background:#C62838;height:80px;vertical-align:top;margin:0 20px;"></td>
<td style="vertical-align:top;padding-left:20px;flex:1;">
<div style="font-size:12px;font-style:italic;color:white;margin-bottom:12px;letter-spacing:0.5px;">
Drive the Extraordinary
</div>
<div style="font-size:12px;color:white;letter-spacing:0.5px;">
<a href="https://facebook.com/raptorsautogroup" style="color:#C62838;margin-right:12px;">f</a>
<a href="https://instagram.com/raptorsautogroup" style="color:#C62838;margin-right:12px;">📷</a>
<a href="https://youtube.com/raptorsautogroup" style="color:#C62838;margin-right:12px;">▶</a>
<a href="https://linkedin.com/company/raptorsautogroup" style="color:#C62838;">in</a>
</div>
</td>
</tr>
</table>
<table width="100%" cellpadding="0" cellspacing="0">
<tr><td style="border-top:1px solid #333;margin:20px 0;"></td></tr>
</table>
<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td style="width:33.33%;padding-right:12px;vertical-align:top;font-size:11px;">
<div style="font-weight:700;color:#C62838;margin-bottom:4px;letter-spacing:0.5px;">📍 LOCATION</div>
<div style="color:#aaa;line-height:1.4;">123 Premium Avenue<br/>Auto City, AC 12345</div>
</td>
<td style="width:33.33%;padding:0 12px;vertical-align:top;font-size:11px;">
<div style="font-weight:700;color:#C62838;margin-bottom:4px;letter-spacing:0.5px;">📞 PHONE</div>
<div style="color:#aaa;"><a href="tel:+1234567890" style="color:#aaa;">+1 (234) 567-890</a></div>
</td>
<td style="width:33.33%;padding-left:12px;vertical-align:top;font-size:11px;">
<div style="font-weight:700;color:#C62838;margin-bottom:4px;letter-spacing:0.5px;">✉️ EMAIL</div>
<div style="color:#aaa;"><a href="mailto:info@raptorsautogroup.com" style="color:#aaa;">info@raptorsautogroup.com</a></div>
</td>
</tr>
</table>
<table width="100%" cellpadding="0" cellspacing="0">
<tr><td style="border-top:1px solid #333;padding-top:15px;margin-top:15px;font-size:10px;color:#666;text-align:center;letter-spacing:0.3px;">
© 2024 Raptors Auto Group. All rights reserved.
</td></tr>
</table>
</td></tr>
</table>

</td></tr>
</table>
</body>
</html>`;

  const text = [
    eyebrow ? eyebrow.toUpperCase() : null,
    heading,
    "",
    ...paragraphs,
    "",
    button ? `${button.label}: ${button.url}` : null,
    button ? "" : null,
    "--",
    footer,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  return { subject, html, text, missing: [...missing] };
}

export function renderManualEmail(options: {
  customerName?: string;
  subject: string;
  message: string;
  siteUrl: string;
  vehicleImageUrl?: string | null;
  vehicleGalleryImages?: VehicleEmailImage[];
  vehicleTitle?: string | null;
  vehicleReference?: string | null;
  vehiclePrice?: string | null;
  vehicleStatus?: string | null;
  vehicleUrl?: string | null;
  footer?: string | null;
}): RenderedEmail {
  const {
    customerName,
    subject,
    message,
    siteUrl,
    vehicleImageUrl,
    vehicleGalleryImages = [],
    vehicleTitle,
    vehicleReference,
    vehiclePrice,
    vehicleStatus,
    vehicleUrl,
    footer,
  } = options;

  const origin = siteUrl.replace(/\/$/, "");
  const logo = `${origin}${BRAND_LOGOS.onLight}`;
  const footerLogo = `${origin}${BRAND_LOGOS.onDark}`;
  const heroImage = vehicleImageUrl || `${origin}/email/enquiry-hero.jpg`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(subject)}</title>
<style>
  body { margin: 0; padding: 0; font-family: "Plus Jakarta Sans", Arial, sans-serif; background-color: #f5f5f5; }
  table { border-collapse: collapse; border-spacing: 0; }
  td { padding: 0; }
  img { display: block; border: 0; }
  a { color: #C62838; text-decoration: none; }
  .container { max-width: 640px; margin: 0 auto; background: white; }
</style>
</head>
<body style="margin:0;padding:20px 0;background:#f5f5f5;font-family:'Plus Jakarta Sans',Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 auto;max-width:640px;">
<tr><td style="background:white;">

<!-- HEADER -->
<table width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid #e9eaec;">
<tr><td style="padding:20px 36px;">
<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td style="vertical-align:middle;width:200px;">
<img src="${escapeHtml(logo)}" alt="Raptors Auto Group" style="width:190px;height:auto;display:block;" />
</td>
<td style="width:1px;background:#C62838;height:60px;vertical-align:middle;"></td>
<td style="padding-left:15px;vertical-align:middle;">
<div style="font-size:11px;font-weight:600;color:#181B20;letter-spacing:0.5px;line-height:1.4;">
PREMIUM CARS.<br/>TRUSTED PARTNER.
</div>
</td>
</tr>
</table>
</td></tr>
</table>

<!-- HERO SECTION -->
<table width="100%" cellpadding="0" cellspacing="0" style="height:240px;background-image:url('${escapeHtml(heroImage)}');background-size:cover;background-position:center;background-repeat:no-repeat;">
<tr><td height="240" background="${escapeHtml(heroImage)}" style="height:240px;background-color:#181B20;background-image:url('${escapeHtml(heroImage)}');background-size:cover;background-position:center;background-repeat:no-repeat;">
<!--[if gte mso 9]>
<v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:640px;height:240px;">
<v:fill type="frame" src="${escapeHtml(heroImage)}" color="#181B20" />
<v:textbox inset="0,0,0,0">
<![endif]-->
<div style="background:linear-gradient(to right, rgba(24,27,32,0.72), rgba(24,27,32,0.08));">
<table width="100%" height="240" cellpadding="0" cellspacing="0">
<tr><td style="padding:40px 36px;vertical-align:middle;height:240px;">
<div style="font-size:36px;font-weight:300;color:#ffffff;line-height:1.1;margin:0;">
Thank you for
</div>
<div style="font-size:36px;font-weight:700;color:#C62838;line-height:1.1;margin:5px 0 12px;">
connecting!
</div>
<div style="font-size:13px;color:#ffffff;line-height:1.5;">
We'll be in touch shortly.
</div>
</td></tr>
</table>
</div>
<!--[if gte mso 9]>
</v:textbox>
</v:rect>
<![endif]-->
</td></tr>
</table>

<!-- MAIN MESSAGE -->
<table width="100%" cellpadding="0" cellspacing="0" bgcolor="white">
<tr><td style="padding:40px 36px;">
<div style="font-size:15px;color:#171A20;line-height:1.6;margin-bottom:20px;">
Hello ${customerName ? escapeHtml(customerName) : "there"},
</div>
<div style="font-size:14px;color:#171A20;line-height:1.6;white-space:pre-wrap;margin-bottom:30px;">
${escapeHtml(message).replace(/\n/g, "<br>")}
</div>
${vehicleUrl ? `<div style="text-align:center;"><a href="${escapeHtml(vehicleUrl)}" style="display:inline-block;background:#C62838;color:white;padding:14px 32px;text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;letter-spacing:0.3px;">View Vehicle →</a></div>` : ''}
</td></tr>
</table>

<!-- VEHICLE SECTION (if applicable) -->
${vehicleTitle || vehicleImageUrl ? `
<table width="100%" cellpadding="0" cellspacing="0" bgcolor="#F0F1F3">
<tr><td style="padding:30px 36px;background:#F0F1F3;">
<div style="font-size:12px;font-weight:700;color:#181B20;letter-spacing:1px;margin-bottom:24px;">
VEHICLE INFORMATION
</div>
${vehicleImageUrl ? `${vehicleUrl ? `<a href="${escapeHtml(vehicleUrl)}" style="display:block;text-decoration:none;">` : ""}<img src="${escapeHtml(vehicleImageUrl)}" alt="${escapeHtml(vehicleTitle || "Vehicle photograph")}" width="568" style="display:block;width:100%;max-width:100%;height:auto;border:0;margin-bottom:16px;" />${vehicleUrl ? "</a>" : ""}` : ""}
${vehicleGalleryImages.slice(0, 2).length ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;"><tr>${vehicleGalleryImages.slice(0, 2).map((image) => `<td width="${Math.floor(100 / Math.min(vehicleGalleryImages.length, 2))}%" style="padding-right:8px;vertical-align:top;"><img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt || vehicleTitle || "Vehicle photograph")}" style="display:block;width:100%;max-width:100%;height:auto;border:0;" /></td>`).join("")}</tr></table>` : ""}
<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td style="width:50%;padding-right:12px;vertical-align:top;">
<div style="font-size:11px;color:#666;letter-spacing:0.5px;margin-bottom:6px;">🚗 VEHICLE</div>
${vehicleTitle ? `<div style="font-size:13px;font-weight:600;color:#171A20;">${escapeHtml(vehicleTitle)}</div>` : ""}
${vehicleReference ? `<div style="font-size:11px;color:#999;margin-top:4px;">Ref: ${escapeHtml(vehicleReference)}</div>` : ''}
</td>
<td style="width:50%;padding-left:12px;vertical-align:top;">
${vehiclePrice ? `
<div>
<div style="font-size:11px;color:#666;letter-spacing:0.5px;margin-bottom:6px;">💰 PRICE</div>
<div style="font-size:13px;font-weight:600;color:#171A20;">${escapeHtml(vehiclePrice)}</div>
</div>
` : ''}
${vehicleStatus ? `
<div style="margin-top:12px;">
<div style="font-size:11px;color:#666;letter-spacing:0.5px;margin-bottom:6px;">📊 STATUS</div>
<div style="font-size:13px;font-weight:600;color:#171A20;">${escapeHtml(vehicleStatus)}</div>
</div>
` : ''}
</td>
</tr>
</table>
</td></tr>
</table>
` : ''}

<!-- FOOTER -->
<table width="100%" cellpadding="0" cellspacing="0" bgcolor="#181B20" style="background:#181B20;color:white;">
<tr><td style="padding:30px 36px;">
<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td style="width:220px;vertical-align:top;padding-bottom:20px;">
<img src="${escapeHtml(footerLogo)}" alt="Raptors Auto Group" width="180" style="display:block;width:180px;max-width:100%;height:auto;border:0;margin-bottom:8px;" />
<div style="font-size:10px;font-weight:700;color:white;letter-spacing:0.5px;">RAPTORS AUTO GROUP</div>
</td>
<td style="width:1px;background:#C62838;height:80px;vertical-align:top;margin:0 20px;"></td>
<td style="vertical-align:top;padding-left:20px;flex:1;">
<div style="font-size:12px;font-style:italic;color:white;margin-bottom:12px;letter-spacing:0.5px;">
Drive the Extraordinary
</div>
<div style="font-size:12px;color:white;letter-spacing:0.5px;">
<a href="https://facebook.com/raptorsautogroup" style="color:#C62838;margin-right:12px;">f</a>
<a href="https://instagram.com/raptorsautogroup" style="color:#C62838;margin-right:12px;">📷</a>
<a href="https://youtube.com/raptorsautogroup" style="color:#C62838;margin-right:12px;">▶</a>
<a href="https://linkedin.com/company/raptorsautogroup" style="color:#C62838;">in</a>
</div>
</td>
</tr>
</table>
<table width="100%" cellpadding="0" cellspacing="0">
<tr><td style="border-top:1px solid #333;margin:20px 0;"></td></tr>
</table>
<table width="100%" cellpadding="0" cellspacing="0">
<tr>
<td style="width:33.33%;padding-right:12px;vertical-align:top;font-size:11px;">
<div style="font-weight:700;color:#C62838;margin-bottom:4px;letter-spacing:0.5px;">📍 LOCATION</div>
<div style="color:#aaa;line-height:1.4;">123 Premium Avenue<br/>Auto City, AC 12345</div>
</td>
<td style="width:33.33%;padding:0 12px;vertical-align:top;font-size:11px;">
<div style="font-weight:700;color:#C62838;margin-bottom:4px;letter-spacing:0.5px;">📞 PHONE</div>
<div style="color:#aaa;"><a href="tel:+1234567890" style="color:#aaa;">+1 (234) 567-890</a></div>
</td>
<td style="width:33.33%;padding-left:12px;vertical-align:top;font-size:11px;">
<div style="font-weight:700;color:#C62838;margin-bottom:4px;letter-spacing:0.5px;">✉️ EMAIL</div>
<div style="color:#aaa;"><a href="mailto:info@raptorsautogroup.com" style="color:#aaa;">info@raptorsautogroup.com</a></div>
</td>
</tr>
</table>
<table width="100%" cellpadding="0" cellspacing="0">
<tr><td style="border-top:1px solid #333;padding-top:15px;margin-top:15px;font-size:10px;color:#666;text-align:center;letter-spacing:0.3px;">
© 2024 Raptors Auto Group. All rights reserved.
</td></tr>
</table>
</td></tr>
</table>

</td></tr>
</table>
</body>
</html>`;

  const text = `${subject}

Hello ${customerName || "there"},

${message}

--
${footer || "Thank you for contacting Raptors Auto Group."}

© 2024 Raptors Auto Group. All rights reserved.`;

  return { subject, html, text, missing: [] };
}
