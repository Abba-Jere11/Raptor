import sanitizeHtml from "sanitize-html";

const DESCRIPTION_TAGS = ["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "blockquote"];

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeVehicleDescription(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const hasFormatting = /<\/?(?:p|br|strong|b|em|i|u|ul|ol|li|blockquote)\b/i.test(trimmed);
  const html = hasFormatting
    ? trimmed
    : trimmed.split(/\n\s*\n/).map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\r?\n/g, "<br>")}</p>`).join("");
  return sanitizeHtml(html, {
    allowedTags: DESCRIPTION_TAGS,
    allowedAttributes: {},
    disallowedTagsMode: "discard",
  });
}
