// Rasterize the official Raptors vector logo PDF and normalize its gray artwork.
import fs from "node:fs";
import path from "node:path";
import * as mupdf from "mupdf";
import sharp from "sharp";

const outDir = "public/brand";
const pdfPath = path.join(outDir, "source", "RAG_logo.pdf");
fs.mkdirSync(outDir, { recursive: true });

const previewPath = path.join(outDir, "source", "RAG_logo-preview.png");
let sourceImage;
if (fs.existsSync(previewPath)) {
  sourceImage = fs.readFileSync(previewPath);
  console.log(`Using attached raster source ${previewPath}`);
} else {
  const doc = mupdf.Document.openDocument(fs.readFileSync(pdfPath), "application/pdf");
  const page = doc.loadPage(0);
  const bounds = page.getBounds();
  const pageW = bounds[2] - bounds[0];
  const pageH = bounds[3] - bounds[1];
  const scale = Math.max(4, Math.ceil(1200 / Math.max(pageW, pageH)));
  sourceImage = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true).asPNG();
  console.log(`Fallback rasterized PDF ${pageW}x${pageH}`);
}

async function normalizeGray(input, neutralHex) {
  const image = sharp(input).ensureAlpha();
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const output = Buffer.from(data);
  const neutral = neutralHex;

  for (let i = 0; i < output.length; i += 4) {
    const r = output[i];
    const g = output[i + 1];
    const b = output[i + 2];

    const nearWhite = r > 248 && g > 248 && b > 248;
    if (nearWhite) {
      output[i + 3] = 0;
      continue;
    }

    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    const isNeutral = spread < 32 && r < 246;
    if (isNeutral) {
      output[i] = neutral;
      output[i + 1] = neutral;
      output[i + 2] = neutral;
      output[i + 3] = 255;
    }

    if (r > g * 1.25 && r > b * 1.25 && r > 120) {
      output[i] = 216;
      output[i + 1] = 24;
      output[i + 2] = 38;
      output[i + 3] = 255;
    }
  }

  return sharp(output, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .trim()
    .toBuffer();
}

const previewSource = await normalizeGray(sourceImage, 0);
const darkSource = await normalizeGray(sourceImage, 255);
const previewInfo = await sharp(previewSource).metadata();

await sharp(previewSource).png().toFile(path.join(outDir, "lockup-light.png"));
await sharp(darkSource).png().toFile(path.join(outDir, "lockup-dark.png"));

if (previewInfo.width && previewInfo.height) {
  const emblemLight = await sharp(previewSource)
    .extract({
      left: 0,
      top: 0,
      width: previewInfo.width,
      height: Math.min(previewInfo.height, Math.round(previewInfo.height * 0.58)),
    })
    .trim()
    .png()
    .toBuffer();
  const emblemDark = await sharp(darkSource)
    .extract({
      left: 0,
      top: 0,
      width: previewInfo.width,
      height: Math.min(previewInfo.height, Math.round(previewInfo.height * 0.58)),
    })
    .trim()
    .png()
    .toBuffer();

  await sharp(emblemLight).png().toFile(path.join(outDir, "emblem-light.png"));
  await sharp(emblemDark).png().toFile(path.join(outDir, "emblem-dark.png"));
}

await sharp(previewSource).png().toFile(path.join(outDir, "source", "RAG_logo-preview.png"));
fs.writeFileSync(
  path.join(outDir, "CREDITS.md"),
  "Official Raptors Auto Group logo from RAG_logo.pdf (vector). Gray is rendered black in light assets and white in dark assets; red is preserved. Decision 8.\n",
);

console.log("Generated black-neutralized Raptors logo variants from the attached PNG/PDF source.");
