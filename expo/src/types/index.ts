// Plain, JSON-serialisable shapes so the backend can return them unchanged.
// All ids are strings; all dates are ISO-8601 strings.

export type Panda = {
  id: string;
  name: string;
  age: number;
  bio: string;
  // Photo URIs or asset ids; no images are bundled yet, so it may be empty.
  photos: string[];
  interests: string[];
  location: string;
  distanceKm: number;
  // Short trait line shown on profile cards, e.g. "Bamboo sommelier".
  trait?: string;
};

export type Match = {
  id: string;
  pandaId: string;
  matchedAt: string;
  // Denormalised so the Matches list needs no message lookup.
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount: number;
};

export type Message = {
  id: string;
  matchId: string;
  sender: "me" | string; // "me" or the panda's id
  text: string;
  sentAt: string;
  read: boolean;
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
};
