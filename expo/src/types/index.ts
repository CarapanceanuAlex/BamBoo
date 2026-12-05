// Plain, JSON-serialisable shapes so the backend can return them unchanged.
// All ids are strings; all dates are ISO-8601 strings.

// Hotlinked Unsplash photo; credit must be shown with it.
export type Photo = {
  id: string;
  url: string;
  thumbUrl: string;
  alt: string;
  author: string;
  authorUrl: string;
  unsplashUrl: string;
};

export type Panda = {
  id: string;
  name: string;
  // Which animal; drives photo search, card tag and the AI prompt.
  species: "giant" | "red";
  age: number;
  bio: string;
  // May be empty; screens then fall back to the ink initial.
  photos: Photo[];
  interests: string[];
  location: string;
  distanceKm: number;
  // Short trait line shown on profile cards, e.g. "Bamboo sommelier".
  trait?: string;
  // Short Notes-style status, at most 60 characters; may hold :emoji: tokens.
  status?: { text: string; updatedAt: string };
  // How this panda talks in chat; drives AI replies.
  personality: string;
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
  reportedAt: string;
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
