import sanitizeHtml from "sanitize-html";

const EMAIL_BODY_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "a", "b", "blockquote", "br", "div", "em", "i", "li", "ol", "p", "span", "strong", "u", "ul",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    ol: ["start"],
    li: ["value"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { a: ["http", "https", "mailto"] },
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer" }, true),
  },
  disallowedTagsMode: "discard",
};

export function sanitizeMailHtml(value: string) {
  return sanitizeHtml(value, EMAIL_BODY_OPTIONS);
}
