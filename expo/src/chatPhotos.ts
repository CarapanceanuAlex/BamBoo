import { giftLabel } from "./gifts";
import type { ChatPhoto, Gift, SentGif } from "./types";

export const MAX_CHAT_PHOTOS = 4;
// Per image, after the picker's JPEG compression (quality 0.5).
export const MAX_IMAGE_BYTES = 1_500_000;
// Total across one message, so a pick stays small.
export const MAX_TOTAL_IMAGE_BYTES = 4_000_000;

// Decoded size of a base64 string.
export function dataUrlBytes(dataUrl: string): number {
  return base64Bytes(dataUrl.slice(dataUrl.indexOf(",") + 1));
}

export function base64Bytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function toDataUrl(base64: string, mime = "image/jpeg"): string {
  return `data:${mime};base64,${base64}`;
}

// What the Matches list shows for a message; photos first, caption if any.
export function messagePreview(
  text: string,
  photoCount: number,
  gift?: Gift,
  gif?: SentGif,
): string {
  if (gift) return `🎁 ${giftLabel(gift.kind)}`;
  if (gif) return text.trim() ? `GIF: ${text.trim()}` : "GIF";
  if (photoCount === 0) return text;
  if (text.trim()) return `📷 ${text}`;
  return photoCount === 1 ? "📷 Photo" : `📷 ${photoCount} photos`;
}

// Plain-text stand-in for the model when it cannot see the images.
export function photoNote(photoCount: number, text: string): string {
  const note = `[they sent you ${photoCount === 1 ? "a photo" : `${photoCount} photos`}]`;
  return text.trim() ? `${note} ${text}` : note;
}

export type PhotoCell = { width: number; height: number };

// Cell sizes for a message's photos: one photo keeps its shape (clamped), 2 to 4 sit in two columns.
export function photoGrid(
  photos: Pick<ChatPhoto, "width" | "height">[],
  width: number,
  gap = 4,
): PhotoCell[] {
  if (photos.length === 0) return [];
  if (photos.length === 1) {
    const { width: w, height: h } = photos[0];
    const ratio = w > 0 && h > 0 ? w / h : 1;
    const clamped = Math.min(Math.max(ratio, 0.75), 1.5);
    return [{ width, height: Math.round(width / clamped) }];
  }
  const cell = Math.floor((width - gap) / 2);
  // An odd last photo spans the full width.
  return photos.map((_, i) =>
    photos.length === 3 && i === 2
      ? { width, height: cell }
      : { width: cell, height: cell },
  );
}
