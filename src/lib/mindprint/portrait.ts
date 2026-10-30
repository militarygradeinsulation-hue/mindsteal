/**
 * Browser-side portrait processing: center-crop to a square and downsize to a
 * 280×280 JPEG small enough (≤ ~120KB binary / ~160KB base64 data URL) to live
 * inside the cloud vault without a separate file server.
 */

const SIZE = 280;
const MAX_DATA_URL = 160_000;

export async function processPortrait(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use a JPG, PNG or WebP image.");
  const bmp = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image processing isn't available in this browser.");
    const side = Math.min(bmp.width, bmp.height);
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    for (const q of [0.85, 0.75, 0.65, 0.55, 0.45]) {
      const dataUrl = canvas.toDataURL("image/jpeg", q);
      if (dataUrl.length <= MAX_DATA_URL) return dataUrl;
    }
    return canvas.toDataURL("image/jpeg", 0.4);
  } finally {
    bmp.close();
  }
}
