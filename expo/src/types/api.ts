import type { Panda } from "./index";

// Request and response shapes of src/api/, as the backend will send them.

// What a user edits about themselves; same fields a Panda shows on a card. No species: every user is a giant panda.
export type UserProfile = Pick<
  Panda,
  "name" | "age" | "bio" | "photos" | "interests" | "location" | "coords"
>;

export type User = {
  id: string;
  email: string;
  // null until the profile setup is done.
  profile: (UserProfile & Pick<Panda, "species">) | null;
};

export type LikeOptions = { superLike?: boolean };

// Saved per user (GET/PUT /me/preferences); Discover's filter sheet and Discovery preferences edit the same values.
export type DiscoveryPreferences = {
  minAge: number;
  maxAge: number;
  // null = any distance.
  maxDistanceKm: number | null;
  interests: string[];
};

// GET/PUT /me/privacy. The backend applies these to what other users see.
export type PrivacySettings = {
  showDistance: boolean;
  // Show my Notes status to matches.
  showStatus: boolean;
  // Hidden from Discover; chats with matches go on.
  paused: boolean;
};

// GET/PUT /me/notification-settings. Stored for the backend's future pushes; the app shows no notifications yet.
export type NotificationSettings = {
  newMatches: boolean;
  messages: boolean;
  superLikes: boolean;
};

export type Block = { pandaId: string; blockedAt: string };
