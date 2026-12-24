import type { SentGif } from "./types";

// What the backend's GET /gifs returns for each GIF (Klipy's response, reduced in gifs.go).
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

// What is stored and sent: the picker's GIF without the preview.
export function toSentGif(gif: Gif): SentGif {
  return {
    url: gif.url,
    width: gif.width,
    height: gif.height,
    ...(gif.title ? { title: gif.title } : {}),
  };
}

// The api accepts only a Klipy-hosted image with a real size.
export const isSentGif = (gif: SentGif | undefined): gif is SentGif =>
  gif !== undefined &&
  typeof gif.url === "string" &&
  KLIPY_MEDIA.test(gif.url) &&
  gif.width > 0 &&
  gif.height > 0;
