import type { ScaleValue } from "../scale";
// Plain, JSON-serialisable shapes so the backend can return them unchanged.
// All ids are strings; all dates are ISO-8601 strings.
import type { PaidTier, TierId } from "./api";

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
  // Server-computed from the logged-in user's coords; the mock value is the fallback. Absent when the panda hides it.
  distanceKm?: number;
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

// What a message can carry besides its text.
export type MessageExtras = {
  photos?: ChatPhoto[];
  gift?: Gift;
  gif?: SentGif;
};

export type Message = {
  id: string;
  matchId: string;
  sender: "me" | string; // "me" or the panda's id
  text: string; // the caption when `photos` is set; may be empty then
  photos?: ChatPhoto[];
  gift?: Gift; // an item sent from the sender's wallet; text is empty then
  gif?: SentGif; // a GIF; never together with `photos`; text is its caption
  sentAt: string;
  read: boolean;
  // "sending" and "failed" only occur on messages from "me".
  status: "sending" | "sent" | "failed";
};

// A video is only ever embedded from its official player, never downloaded or re-hosted.
export type PostVideo =
  | { provider: "youtube"; videoId: string }
  // `href` is the public page of the video; the plugin player is built from it. `source` is the page that posted it, for the credit.
  | { provider: "facebook"; href: string; source?: string };

export type PostMedia =
  { kind: "photo"; photo: Photo } | { kind: "video"; video: PostVideo };

// A creator panda's post on the Bamboon feed (GET /mood/posts). Locked posts need `requiredTier` or `coinPrice`.
export type MoodPost = {
  id: string;
  // The creator: a panda's id, or "me" for a post the user made.
  pandaId: "me" | string;
  caption: string;
  media: PostMedia;
  postedAt: string;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  // Free to view when neither is set; either one is enough to unlock.
  requiredTier?: PaidTier;
  // Price in coins; paying unlocks the post for good.
  coinPrice?: number;
  // Computed by the server for the logged-in user (plan met or already bought).
  locked: boolean;
};

// A GIF sent in a comment or a chat: the full-size URL as Klipy returned it, plus its size so the layout never jumps.
export type SentGif = {
  url: string;
  width: number;
  height: number;
  // Klipy's title; the AI panda is told about it ("[they sent you a GIF: <title>]").
  title?: string;
};

export type MoodComment = {
  id: string;
  postId: string;
  // "me" or the panda's id.
  authorId: "me" | string;
  // May be empty when `gif` or `gift` is set.
  text: string;
  gif?: SentGif;
  // A tip sent with the comment (same shape as in chat); text may be empty then.
  gift?: Gift;
  // Set on replies (one level deep): the top-level comment they sit under.
  parentId?: string;
  // Set on replies: author id ("me" or a panda id) of the comment or reply the user tapped Reply on.
  replyToAuthorId?: string;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
};

export type ThemeMode = "light" | "dark" | "system";

export type UserPreferences = {
  themeMode: ThemeMode;
  // Multipliers from src/scale.ts; text scales the named font sizes, UI the spacing and sizes.
  textScale: ScaleValue;
  uiScale: ScaleValue;
};
