// Preserve framing within the existing cloud vault budget.
const SIZE = 960;
const MAX_DATA_URL = 160_000;

export async function processPortrait(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use a JPG, PNG or WebP image.");
  const bmp = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image processing isn't available in this browser.");
    for(const limit of [SIZE,720,480,320]){
      const scale=Math.min(1,limit/Math.max(bmp.width,bmp.height));
      canvas.width=Math.max(1,Math.round(bmp.width*scale));
      canvas.height=Math.max(1,Math.round(bmp.height*scale));
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
      for(const quality of [.92,.83,.72]){
        const data=canvas.toDataURL("image/jpeg",quality);
        if(data.length<=MAX_DATA_URL)return data;
      }
    }
    throw new Error("Choose a smaller photo.");
  } finally {
    bmp.close();
  }
}
