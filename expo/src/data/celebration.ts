import type { UnsplashPhoto } from "../types";
import photos from "./photos.json";

// Photos for the full-screen perk pages (payment success, switching back to Free): giant pandas only, picked from the
// stored Unsplash photos, one per page in this order; the last page always shows `couplePhoto`.
const pageIds = [
  "j5cxrS2v1KE",
  "s-fD5Tpew2k",
  "VWy0C3oOmQk",
  "jONdVvLLxok",
  "T9Tqf2zq3A8",
  "DwqZAlXL-m8",
  "nfzkfpjN_xc",
  "oJDIDiT8Xks",
  "lIxInU8N6aE",
  "2lZW0RN6DlI",
];

const stored = Object.values(photos).flat() as UnsplashPhoto[];
const byId = (id: string) => stored.find((p) => p.id === id);

export const celebrationPhotos: UnsplashPhoto[] = pageIds
  .map(byId)
  .filter((p): p is UnsplashPhoto => Boolean(p));

// Two giant pandas together, for "Ready to find your bookie?". Fetched once from the Unsplash API (with its
// download ping); credit required wherever it shows.
export const couplePhoto: UnsplashPhoto = {
  id: "RPNJpDW5z_8",
  url: "https://images.unsplash.com/photo-1729862564064-a8ee89bb6b80?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxhbGx8fHx8fHx8fHwxNzk2NTA1NDU1fA&ixlib=rb-4.1.0&q=80&w=1080",
  thumbUrl:
    "https://images.unsplash.com/photo-1729862564064-a8ee89bb6b80?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxhbGx8fHx8fHx8fHwxNzk2NTA1NDU1fA&ixlib=rb-4.1.0&q=80&w=400",
  alt: "Two giant pandas nuzzling on a wooden climbing frame",
  author: "Simone Dinoia",
  authorUrl:
    "https://unsplash.com/@simonedna?utm_source=bamboo&utm_medium=referral",
  unsplashUrl:
    "https://unsplash.com/photos/a-couple-of-panda-bears-sitting-next-to-each-other-RPNJpDW5z_8?utm_source=bamboo&utm_medium=referral",
};

// One giant panda alone, slumped over a log in a grey room: the last page of switching back to Free.
export const sadPhoto: UnsplashPhoto = {
  id: "K22SK31G-QM",
  url: "https://images.unsplash.com/photo-1560343787-b90cb337028e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxhbGx8fHx8fHx8fHwxNzk2NTA1NTYzfA&ixlib=rb-4.1.0&q=80&w=1080",
  thumbUrl:
    "https://images.unsplash.com/photo-1560343787-b90cb337028e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxhbGx8fHx8fHx8fHwxNzk2NTA1NTYzfA&ixlib=rb-4.1.0&q=80&w=400",
  alt: "A lone giant panda slumped over a log in a grey room",
  author: "Ningyu",
  authorUrl:
    "https://unsplash.com/@hnyuuu?utm_source=bamboo&utm_medium=referral",
  unsplashUrl:
    "https://unsplash.com/photos/white-and-black-panda-K22SK31G-QM?utm_source=bamboo&utm_medium=referral",
};
