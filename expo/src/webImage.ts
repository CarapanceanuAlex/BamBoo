// Web only: the image picker ignores `quality` in the browser, so phone-sized photos are shrunk here with a
// canvas before sending (native already gets a compressed file from the picker).
const MAX_SIDE = 1600;

export async function shrinkForWeb(
  uri: string,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof document === "undefined") return null;
  const img = new Image();
  img.src = uri;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const scale = Math.min(
    1,
    MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const width = Math.round(img.naturalWidth * scale);
  const height = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  // JPEG has no transparency: paint white first, or transparent PNG areas turn black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(img, 0, 0, width, height);
  return { dataUrl: canvas.toDataURL("image/jpeg", 0.7), width, height };
}
