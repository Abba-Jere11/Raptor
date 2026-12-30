import path from "node:path";
import { Font } from "@react-pdf/renderer";

const FONTS = path.join(process.cwd(), "src", "lib", "pdf", "fonts");
let registered = false;

export function registerPdfFonts() {
  if (registered) return;
  Font.register({
    family: "Inter",
    fonts: [
      { src: path.join(FONTS, "inter-400.woff"), fontWeight: 400 },
      { src: path.join(FONTS, "inter-600.woff"), fontWeight: 600 },
    ],
  });
  Font.register({
    family: "Jakarta",
    fonts: [
      { src: path.join(FONTS, "jakarta-600.woff"), fontWeight: 600 },
      { src: path.join(FONTS, "jakarta-700.woff"), fontWeight: 700 },
    ],
  });
  Font.register({ family: "Mono", src: path.join(FONTS, "mono-500.woff") });
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

export const PDF_BRAND = {
  white: "#FFFFFF",
  platinum: "#E9EAEC",
  crimson: "#C62838",
  slate: "#68717B",
  charcoal: "#24272B",
  silver: "#B7BCC2",
};

export const PDF_LOGO = path.join(process.cwd(), "public", "brand", "emblem-dark.png");
