import type { ScaleValue } from "../scale";
// Plain, JSON-serialisable shapes so the backend can return them unchanged.
// All ids are strings; all dates are ISO-8601 strings.
import type { TierId } from "./api";

export type * from "./api";

type PhotoBase = {
  id: string;
  url: string;
  thumbUrl: string;
  alt: string;
};

// Hotlinked Unsplash photo; credit must be shown with it.
export type UnsplashPhoto = PhotoBase & {
  source?: "unsplash";
  author: string;
  authorUrl: string;
  unsplashUrl: string;
};

// Picked by the user from their own library; no credit.
export type UserPhoto = PhotoBase & { source: "user" };

export type Photo = UnsplashPhoto | UserPhoto;

export type Coords = { lat: number; lng: number };

export type Panda = {
  id: string;
  // "ai" pandas are answered by the chat model; "user" profiles belong to real people.
  kind: "ai" | "user";
  name: string;
  // Never shown to users: red pandas are impostors posing as giant pandas, and reports can catch them.
  species: "giant" | "red";
  age: number;
  bio: string;
  // May be empty; screens then fall back to the ink initial.
  photos: Photo[];
  // Ids from src/interests.ts.
  interests: string[];
  location: string;
  coords?: Coords;
  // Server-computed from the logged-in user's coords; the mock value is the fallback.
  distanceKm: number;
  // Short trait line shown on profile cards, e.g. "Bamboo sommelier".
  trait?: string;
  // Short Notes-style status, at most 60 characters; may hold :emoji: tokens.
  status?: { text: string; updatedAt: string };
  // How this panda talks in chat; drives AI replies. Only for kind "ai".
  personality?: string;
  // Paid members carry a badge (Premium gold, Bamboo+ green); the server sets it. Absent = free.
  tier?: TierId;
  // A boost is running: shown first in Discover.
  boosted?: boolean;
};

export type Match = {
  id: string;
  pandaId: string;
  matchedAt: string;
  // Denormalised so the Matches list needs no message lookup.
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount: number;
  // Matched by a super-like.
  superLike?: boolean;
};

export type SwipeDirection = "like" | "pass" | "superlike";

export type Report = {
  pandaId: string;
  reason: string;
  details?: string;
  reportedAt: string;
};

// A picture sent in chat. `dataUrl` (base64 JPEG) stays on this device so the AI can see it; the backend never stores it.
export type ChatPhoto = {
  uri: string;
  width: number;
  height: number;
  dataUrl?: string;
};

// What a chat gift can be (coins cannot be given).
export type GiftKind = "bamboo" | "lantern" | "flute";
export type Gift = { kind: GiftKind; count: number };

export type Message = {
  id: string;
  matchId: string;
  sender: "me" | string; // "me" or the panda's id
  text: string; // the caption when `photos` is set; may be empty then
  photos?: ChatPhoto[];
  gift?: Gift; // an item sent from the sender's wallet; text is empty then
  sentAt: string;
  read: boolean;
  // "sending" and "failed" only occur on messages from "me".
  status: "sending" | "sent" | "failed";
};

// Mood = a "Mood Lounge" category (a vibe like "Cozy") that recommends pandas.
export type Mood = {
  id: string;
  name: string;
  glyph: string; // single kanji used by InkSeal
  description: string;
  pandaIds: string[];
};

export type ThemeMode = "light" | "dark" | "system";

export type UserPreferences = {
  themeMode: ThemeMode;
  // Multipliers from src/scale.ts; text scales the named font sizes, UI the spacing and sizes.
  textScale: ScaleValue;
  uiScale: ScaleValue;
};
