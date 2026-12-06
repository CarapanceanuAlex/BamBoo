import type { SentGif } from "./types";

// What the server route src/app/api/gifs+api.ts returns for each GIF (Klipy's response, reduced).
export type Gif = {
  id: string;
  previewUrl: string;
  url: string;
  width: number;
  height: number;
  // Klipy's title, used as the accessible name.
  title?: string;
};

// Klipy serves its files from this host only (https), so a sent GIF can't point anywhere else.
const KLIPY_MEDIA = /^https:\/\/static\.klipy\.com\//;

type Variant = { url?: unknown; width?: unknown; height?: unknown };

const isVariant = (
  v: unknown,
): v is { url: string; width: number; height: number } => {
  if (typeof v !== "object" || v === null) return false;
  const { url, width, height } = v as Variant;
  return (
    typeof url === "string" &&
    KLIPY_MEDIA.test(url) &&
    typeof width === "number" &&
    typeof height === "number" &&
    width > 0 &&
    height > 0
  );
};

// Klipy item: `file.<size>.gif.{url,width,height}`. The sent GIF is the sm one (md, hd, xs if missing), the picker grid uses xs (else sm).
export function normalizeGif(item: unknown): Gif | null {
  if (typeof item !== "object" || item === null) return null;
  const { id, file, title } = item as {
    id?: unknown;
    file?: unknown;
    title?: unknown;
  };
  if ((typeof id !== "number" && typeof id !== "string") || !file) return null;
  const sizes = file as Record<string, { gif?: unknown } | undefined>;
  const full = [
    sizes.sm?.gif,
    sizes.md?.gif,
    sizes.hd?.gif,
    sizes.xs?.gif,
  ].find(isVariant);
  const preview = [sizes.xs?.gif, sizes.sm?.gif].find(isVariant) ?? full;
  if (!full || !preview) return null;
  return {
    id: String(id),
    previewUrl: preview.url,
    url: full.url,
    width: full.width,
    height: full.height,
    ...(typeof title === "string" && title.trim()
      ? { title: title.trim() }
      : {}),
  };
}

// Klipy ids the customer by an opaque stable string; hashed so no account id leaves the server unchanged.
export async function customerId(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

// What is stored and sent: the picker's GIF without the preview.
export function toSentGif(gif: Gif): SentGif {
  return {
    url: gif.url,
    width: gif.width,
    height: gif.height,
    ...(gif.title ? { title: gif.title } : {}),
  };
}

export const INVALID_GIF_MESSAGE = "That GIF cannot be used.";

// The api accepts only a Klipy-hosted image with a real size.
export const isSentGif = (gif: SentGif | undefined): gif is SentGif =>
  gif !== undefined &&
  typeof gif.url === "string" &&
  KLIPY_MEDIA.test(gif.url) &&
  gif.width > 0 &&
  gif.height > 0;
