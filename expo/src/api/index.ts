// Mock stand-in for the colleague's Neon backend: same async shape as the future REST calls, so only this folder changes then.
import { Platform } from "react-native";
import {
  forgetPandas,
  getMessagesForMatch,
  initialMatches,
  pandas,
  rememberPandas,
} from "../data";
import { threadParentId } from "../moodThreads";
import {
  moodCommentSeeds,
  moodPostSeeds,
  type MoodPostSeed,
} from "../data/moodPosts";
import {
  coinUnlockError,
  CREATOR_SHARE_PERCENT,
  creatorShare,
  isOwnPost,
  isPostLocked,
  MAX_COMMENT_LENGTH,
  newPostError,
  OWN_ID,
} from "../moodPosts";
import { isValidEmail } from "../account";
import { isValidImageDataUrl, messagePreview } from "../chatPhotos";
import { INVALID_GIF_MESSAGE, isSentGif } from "../gifsKlipy";
import { giftKinds, giftNames, MAX_GIFT_COUNT } from "../gifts";
import { defaultFilters } from "../filters";
import { maxReportDetails } from "../reports";
import {
  DAILY_BAMBOO,
  exchangeById,
  FLUTE_DURATION_MS,
  isFluteActive,
  itemById,
  monthlyBonus,
  packById,
  isPackId,
} from "../shop";
import {
  addMonth,
  BOOST_COOLDOWN_MS,
  BOOST_DURATION_MS,
  boostPhase,
  currentUsage,
  emptyUsage,
  formatCountdown,
  remaining,
  tierHasPerk,
  tierIds,
} from "../tiers";
import type {
  AppNotification,
  Gift,
  Block,
  Boost,
  Coords,
  CreatorEarnings,
  DiscoveryPreferences,
  LikeOptions,
  LikesReceived,
  Match,
  ChatPhoto,
  Message,
  MessageExtras,
  MoodComment,
  MoodPost,
  NotificationSettings,
  Panda,
  Perk,
  PaidTier,
  PrivacySettings,
  Photo,
  SentGif,
  Wallet,
  Subscription,
  TierId,
  Usage,
  UsageKind,
  User,
  UserPhoto,
  UserProfile,
} from "../types";

// Share of sendMessage calls that fail on purpose. Raise it (e.g. 0.3) to test "Failed — tap to retry".
const mockFailRate = 0;
const mockDelayMs = 300;

const delay = () => new Promise((resolve) => setTimeout(resolve, mockDelayMs));

// Thrown for expected failures; the message is safe to show to the user. status mirrors an HTTP status.
// A paid-tier limit adds code (429 "limit_reached", 403 "upgrade_required") and the perk to show on the paywall.
export class ApiError extends Error {
  status?: number;
  code?: "limit_reached" | "upgrade_required";
  perk?: Perk;
  constructor(
    message: string,
    status?: number,
    limit?: { code: "limit_reached" | "upgrade_required"; perk: Perk },
  ) {
    super(message);
    this.status = status;
    this.code = limit?.code;
    this.perk = limit?.perk;
  }
}

// The perk a paywall should highlight when this error is a tier limit.
export const limitPerk = (error: unknown): Perk | undefined =>
  error instanceof ApiError && error.code ? error.perk : undefined;

// Only ApiError text is meant for users; anything else gets the generic message.
export const userMessage = (
  error: unknown,
  fallback = "Something went wrong. Try again.",
) => (error instanceof ApiError ? error.message : fallback);

type ApiUser = { id: string; email: string };

// Per-user data, so a second account never inherits the first one's matches.
type UserData = {
  profile: User["profile"];
  matches: Match[];
  threads: Record<string, Message[]>;
  preferences: DiscoveryPreferences;
  privacy: PrivacySettings;
  notifications: NotificationSettings;
  status: MyStatus | null;
  blocks: Block[];
  // Demo subscription: no real billing.
  tier: TierId;
  renewsAt: string | null;
  usage: Usage;
  boost: Boost;
  // Bamboo wallet; claimedOn is the local date (YYYY-MM-DD) of the last daily claim.
  coins: number;
  bamboo: number;
  lanterns: number;
  flutes: number;
  likesUnlockedUntil: string | null;
  extraSuperLikes: number;
  extraUndos: number;
  claimedOn: string | null;
  creditedPayments: Set<string>;
  // Mock only: the demo account's starting bamboo is given once, not on every login.
  seeded: boolean;
  // What each like or super-like cost, so undo can give it back: a daily count (on that day's counter) or a bought extra.
  charges: Record<string, Charge>;
  // Bamboon feed: what this user liked, bought with coins and wrote.
  mood: {
    likedPosts: Set<string>;
    unlockedPosts: Set<string>;
    comments: MoodComment[];
    likedComments: Set<string>;
    // Posts this user made (shown only to them in the mock), newest last.
    posts: MoodPostSeed[];
  };
  // Mock only: coins earned from unlocks of my posts. `fans` lists the pandas that unlocked each post (credited once);
  // `total` is lifetime and survives deleting a post.
  earnings: { total: number; fans: Record<string, string[]> };
  // Notification events, oldest first, ids increasing (GET /me/notifications). Mock only: `createdAt` (ms) is when this data
  // began, `activityDone` how many simulated events happened, `superLikedBy` the pandas that super-liked me.
  feed: AppNotification[];
  feedSeq: number;
  createdAt: number;
  activityDone: number;
  superLikedBy: string[];
};

const db: Record<string, UserData> = {};
let apiUser: ApiUser | null = null;

// The real backend reads the user from the Bearer token; the mock is told who it is instead.
export function setApiUser(id: string | null, email = "") {
  if (id !== apiUser?.id) forgetPandas();
  apiUser = id ? { id, email } : null;
}

function requireData(): { user: ApiUser; data: UserData } {
  if (!apiUser) throw new ApiError("You are not logged in.", 401);
  // Copied, not shared: each new user starts with their own seeded matches.
  db[apiUser.id] ??= {
    profile: null,
    matches: [...initialMatches],
    threads: {},
    preferences: defaultFilters,
    privacy: { showDistance: true, showStatus: true, paused: false },
    status: null,
    notifications: {
      newMatches: true,
      messages: true,
      superLikes: true,
      earnings: true,
    },
    blocks: [],
    tier: "free",
    renewsAt: null,
    usage: emptyUsage(new Date()),
    boost: { availableAt: new Date().toISOString(), activeUntil: null },
    coins: 0,
    bamboo: 0,
    lanterns: 0,
    flutes: 0,
    likesUnlockedUntil: null,
    extraSuperLikes: 0,
    extraUndos: 0,
    claimedOn: null,
    creditedPayments: new Set(),
    seeded: false,
    charges: {},
    mood: {
      likedPosts: new Set(),
      unlockedPosts: new Set(),
      comments: [],
      likedComments: new Set(),
      posts: [],
    },
    earnings: { total: 0, fans: {} },
    feed: [],
    feedSeq: 0,
    createdAt: Date.now(),
    activityDone: 0,
    superLikedBy: [],
  };
  return { user: apiUser, data: db[apiUser.id] };
}

// Captures the user before the network delay, so a call in flight when the user changes cannot write into the next user's data.
async function begin() {
  const context = requireData();
  await delay();
  if (apiUser?.id !== context.user.id) {
    throw new ApiError("You are not logged in.", 401);
  }
  return context;
}

// Great-circle distance in whole km; the backend computes this from both profiles' lat/lng.
export function haversineKm(a: Coords, b: Coords): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)));
}

// Mock only: places a panda 1 to 50 km from the user, at a bearing and distance seeded by its id so it never jumps.
// The real backend uses true positions and haversines those.
function scatterAround(mine: Coords, pandaId: string): Coords {
  let hash = 0;
  for (const char of pandaId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const km = 1 + (hash % 50);
  const bearing = (((hash >>> 6) % 360) * Math.PI) / 180;
  const lat = mine.lat + (km * Math.cos(bearing)) / 111;
  const lng =
    mine.lng +
    (km * Math.sin(bearing)) / (111 * Math.cos((mine.lat * Math.PI) / 180));
  return { lat, lng };
}

// Sets coords and distanceKm relative to the logged-in user; without user coords the mock values stay.
export function withMyDistance(panda: Panda): Panda {
  const mine = apiUser ? db[apiUser.id]?.profile?.coords : undefined;
  if (!mine) return panda;
  const coords = scatterAround(mine, panda.id);
  return { ...panda, coords, distanceKm: haversineKm(mine, coords) };
}

export const backendBaseUrl = () =>
  process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

export const backendApiConfigured = () => Boolean(backendBaseUrl());

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUserPhoto(value: unknown): value is UserPhoto {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.url === "string" &&
    typeof value.thumbUrl === "string" &&
    typeof value.alt === "string" &&
    value.source === "user"
  );
}

function isPhoto(value: unknown): value is Photo {
  if (!isRecord(value) || typeof value.id !== "string") return false;
  if (
    typeof value.url !== "string" ||
    typeof value.thumbUrl !== "string" ||
    typeof value.alt !== "string"
  ) {
    return false;
  }
  if (value.source === "user") return isUserPhoto(value);
  return (
    (value.source === undefined || value.source === "unsplash") &&
    typeof value.author === "string" &&
    typeof value.authorUrl === "string" &&
    typeof value.unsplashUrl === "string"
  );
}

function isPanda(value: unknown): value is Panda {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    (value.kind !== "ai" && value.kind !== "user") ||
    typeof value.name !== "string" ||
    (value.species !== "giant" && value.species !== "red") ||
    typeof value.age !== "number" ||
    typeof value.bio !== "string" ||
    !Array.isArray(value.photos) ||
    !value.photos.every(isPhoto) ||
    !Array.isArray(value.interests) ||
    !value.interests.every((interest) => typeof interest === "string") ||
    typeof value.location !== "string" ||
    (value.distanceKm !== undefined && typeof value.distanceKm !== "number")
  ) {
    return false;
  }
  if (
    value.coords !== undefined &&
    (!isRecord(value.coords) ||
      typeof value.coords.lat !== "number" ||
      typeof value.coords.lng !== "number")
  ) {
    return false;
  }
  if (
    value.status !== undefined &&
    (!isRecord(value.status) ||
      typeof value.status.text !== "string" ||
      typeof value.status.updatedAt !== "string")
  ) {
    return false;
  }
  return (
    (value.trait === undefined || typeof value.trait === "string") &&
    (value.personality === undefined ||
      typeof value.personality === "string") &&
    (value.tier === undefined ||
      value.tier === "free" ||
      value.tier === "plus" ||
      value.tier === "premium") &&
    (value.boosted === undefined || typeof value.boosted === "boolean")
  );
}

function isMatch(value: unknown): value is Match {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.pandaId === "string" &&
    typeof value.matchedAt === "string" &&
    typeof value.unreadCount === "number" &&
    (value.superLike === undefined || typeof value.superLike === "boolean") &&
    (value.panda === undefined || isPanda(value.panda))
  );
}

function isSubscription(value: unknown): value is Subscription {
  return (
    isRecord(value) &&
    (value.tier === "free" ||
      value.tier === "plus" ||
      value.tier === "premium") &&
    (value.renewsAt === null || typeof value.renewsAt === "string") &&
    isRecord(value.usage) &&
    typeof value.usage.likes === "number" &&
    typeof value.usage.superLikes === "number" &&
    typeof value.usage.undos === "number" &&
    typeof value.usage.resetsAt === "string" &&
    isRecord(value.boost) &&
    typeof value.boost.availableAt === "string" &&
    (value.boost.activeUntil === null ||
      typeof value.boost.activeUntil === "string")
  );
}

function isWallet(value: unknown): value is Wallet {
  return (
    isRecord(value) &&
    typeof value.coins === "number" &&
    typeof value.bamboo === "number" &&
    typeof value.lanterns === "number" &&
    typeof value.flutes === "number" &&
    (value.likesUnlockedUntil === null ||
      typeof value.likesUnlockedUntil === "string") &&
    typeof value.extraSuperLikes === "number" &&
    typeof value.extraUndos === "number" &&
    (value.nextDailyClaimAt === null ||
      typeof value.nextDailyClaimAt === "string")
  );
}

function isServerChatPhoto(value: unknown): value is {
  url: string;
  width: number;
  height: number;
} {
  return (
    isRecord(value) &&
    typeof value.url === "string" &&
    typeof value.width === "number" &&
    typeof value.height === "number"
  );
}

function isServerGif(value: unknown): value is SentGif {
  return (
    isRecord(value) &&
    typeof value.url === "string" &&
    typeof value.width === "number" &&
    typeof value.height === "number" &&
    (value.title === undefined || typeof value.title === "string")
  );
}

function isServerMessage(value: unknown): value is {
  id: string;
  matchId: string;
  sender: string;
  text: string;
  photos?: { url: string; width: number; height: number }[];
  gift?: Gift;
  gif?: SentGif;
  sentAt: string;
  read: boolean;
} {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.matchId !== "string" ||
    typeof value.sender !== "string" ||
    typeof value.text !== "string" ||
    typeof value.sentAt !== "string" ||
    typeof value.read !== "boolean"
  ) {
    return false;
  }
  if (
    value.photos !== undefined &&
    (!Array.isArray(value.photos) || !value.photos.every(isServerChatPhoto))
  ) {
    return false;
  }
  if (
    value.gift !== undefined &&
    (!isRecord(value.gift) ||
      (value.gift.kind !== "bamboo" &&
        value.gift.kind !== "lantern" &&
        value.gift.kind !== "flute") ||
      typeof value.gift.count !== "number")
  ) {
    return false;
  }
  return (
    value.gif === undefined || (isServerGif(value.gif) && isSentGif(value.gif))
  );
}

function toMessage(value: {
  id: string;
  matchId: string;
  sender: string;
  text: string;
  photos?: { url: string; width: number; height: number }[];
  gift?: Gift;
  gif?: SentGif;
  sentAt: string;
  read: boolean;
}): Message {
  return {
    id: value.id,
    matchId: value.matchId,
    sender: value.sender === apiUser?.id ? "me" : value.sender,
    text: value.text,
    ...(value.photos
      ? {
          photos: value.photos.map((photo) => ({
            uri: photo.url,
            width: photo.width,
            height: photo.height,
          })),
        }
      : {}),
    ...(value.gift ? { gift: value.gift } : {}),
    ...(value.gif ? { gif: value.gif } : {}),
    sentAt: value.sentAt,
    read: value.read,
    status: "sent",
  };
}

function isBlock(value: unknown): value is Block {
  return (
    isRecord(value) &&
    typeof value.pandaId === "string" &&
    typeof value.blockedAt === "string" &&
    (value.panda === undefined || isPanda(value.panda))
  );
}

// Matches and blocks carry the other panda's profile: it goes to the lookup (getPandaById), the item keeps its id.
function withoutPanda<T extends object>(item: T): T {
  const { panda, ...rest } = item as T & { panda?: Panda };
  if (panda) rememberPandas([panda]);
  return rest as T;
}

const isGiftValue = (value: unknown): value is Gift =>
  isRecord(value) &&
  (value.kind === "bamboo" ||
    value.kind === "lantern" ||
    value.kind === "flute") &&
  typeof value.count === "number";

function isPostMedia(value: unknown): value is MoodPost["media"] {
  if (!isRecord(value)) return false;
  if (value.kind === "photo") return isPhoto(value.photo);
  const video = value.video;
  return (
    value.kind === "video" &&
    isRecord(video) &&
    ((video.provider === "youtube" && typeof video.videoId === "string") ||
      (video.provider === "facebook" && typeof video.href === "string"))
  );
}

function isMoodPost(value: unknown): value is MoodPost {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.pandaId === "string" &&
    typeof value.caption === "string" &&
    isPostMedia(value.media) &&
    typeof value.postedAt === "string" &&
    typeof value.likeCount === "number" &&
    typeof value.likedByMe === "boolean" &&
    typeof value.commentCount === "number" &&
    typeof value.locked === "boolean" &&
    (value.requiredTier === undefined ||
      value.requiredTier === "plus" ||
      value.requiredTier === "premium") &&
    (value.coinPrice === undefined || typeof value.coinPrice === "number") &&
    (value.panda === undefined || isPanda(value.panda))
  );
}

function isMoodComment(value: unknown): value is MoodComment {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.postId === "string" &&
    typeof value.authorId === "string" &&
    typeof value.text === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.likeCount === "number" &&
    typeof value.likedByMe === "boolean" &&
    (value.gif === undefined ||
      (isServerGif(value.gif) && isSentGif(value.gif))) &&
    (value.gift === undefined || isGiftValue(value.gift)) &&
    (value.parentId === undefined || typeof value.parentId === "string") &&
    (value.replyToAuthorId === undefined ||
      typeof value.replyToAuthorId === "string") &&
    (value.author === undefined || isPanda(value.author))
  );
}

// A comment carries its author's profile as `author`: it goes to the lookup like a match's `panda`.
function withoutAuthor(comment: MoodComment): MoodComment {
  const { author, ...rest } = comment as MoodComment & { author?: Panda };
  if (author) rememberPandas([author]);
  return rest;
}

function backendPost(body: unknown): MoodPost {
  if (!isMoodPost(body)) {
    throw new ApiError("The backend returned an invalid post.", 502);
  }
  return withoutPanda(body);
}

function backendComment(body: unknown): MoodComment {
  if (!isMoodComment(body)) {
    throw new ApiError("The backend returned an invalid comment.", 502);
  }
  return withoutAuthor(body);
}

const postPath = (postId: string) =>
  `/api/v1/mood/posts/${encodeURIComponent(postId)}`;

function isPreferences(value: unknown): value is DiscoveryPreferences {
  return (
    isRecord(value) &&
    Number.isInteger(value.minAge) &&
    Number.isInteger(value.maxAge) &&
    (value.maxDistanceKm === null ||
      (typeof value.maxDistanceKm === "number" &&
        Number.isInteger(value.maxDistanceKm))) &&
    Array.isArray(value.interests) &&
    value.interests.every((interest) => typeof interest === "string")
  );
}

function isPrivacy(value: unknown): value is PrivacySettings {
  return (
    isRecord(value) &&
    typeof value.showDistance === "boolean" &&
    typeof value.showStatus === "boolean" &&
    typeof value.paused === "boolean"
  );
}

function isNotificationSettings(value: unknown): value is NotificationSettings {
  return (
    isRecord(value) &&
    typeof value.newMatches === "boolean" &&
    typeof value.messages === "boolean" &&
    typeof value.superLikes === "boolean" &&
    typeof value.earnings === "boolean"
  );
}

function isUser(value: unknown): value is User {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.email !== "string"
  ) {
    return false;
  }
  if (value.profile === null) return true;
  if (!isRecord(value.profile)) return false;
  const profile = value.profile;
  return (
    typeof profile.name === "string" &&
    typeof profile.age === "number" &&
    typeof profile.bio === "string" &&
    Array.isArray(profile.photos) &&
    profile.photos.every(isUserPhoto) &&
    Array.isArray(profile.interests) &&
    profile.interests.every((interest) => typeof interest === "string") &&
    typeof profile.location === "string" &&
    profile.species === "giant" &&
    (profile.coords === undefined ||
      (isRecord(profile.coords) &&
        typeof profile.coords.lat === "number" &&
        typeof profile.coords.lng === "number"))
  );
}

const UNREACHABLE = "Could not reach the backend. Check your connection.";

// A wallet spend carries a clientId. If the connection drops (the server may still have charged), it is sent once
// more with the same id; the server answers a repeat with the current state instead of charging again.
async function walletSpend(
  path: string,
  accessToken: string,
  body: Record<string, unknown> = {},
): Promise<unknown> {
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...body,
      clientId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    }),
  };
  try {
    return await backendJSON(path, accessToken, init);
  } catch (error) {
    if (!(error instanceof ApiError) || error.message !== UNREACHABLE) {
      throw error;
    }
    return backendJSON(path, accessToken, init);
  }
}

async function backendJSON(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<unknown> {
  const baseUrl = backendBaseUrl();
  if (!baseUrl) throw new ApiError("The backend URL is not configured.", 503);
  if (!accessToken) throw new ApiError("You are not logged in.", 401);

  let response: Response;
  try {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    headers.set(
      "X-Timezone",
      Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    );
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiError(UNREACHABLE, 503);
  }

  if (response.status === 204 && response.ok) return null;
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(
      response.ok
        ? "The backend returned an invalid response."
        : "The backend request failed.",
      response.status,
    );
  }
  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.error === "string"
        ? body.error
        : "The backend request failed.";
    const code =
      isRecord(body) &&
      (body.code === "limit_reached" || body.code === "upgrade_required")
        ? body.code
        : undefined;
    const perk =
      isRecord(body) && typeof body.perk === "string" ? body.perk : undefined;
    if (
      code &&
      (perk === "likes" ||
        perk === "superLikes" ||
        perk === "undos" ||
        perk === "whoLikedYou" ||
        perk === "impostorRadar" ||
        perk === "boost" ||
        perk === "goldSeal" ||
        perk === "noAds" ||
        perk === "bambooBonus")
    ) {
      throw new ApiError(message, response.status, { code, perk });
    }
    throw new ApiError(message, response.status);
  }
  return body;
}

export async function verifyBackendSession(
  accessToken: string,
  expectedUserId: string,
): Promise<User> {
  const body = await backendJSON("/api/v1/me", accessToken);
  if (!isUser(body) || body.id !== expectedUserId) {
    throw new ApiError("The backend returned an invalid account.", 502);
  }
  return body;
}

// The logged-in user; the profile stays null until setup is done.
export async function getMe(): Promise<User> {
  const { user, data } = await begin();
  return { id: user.id, email: user.email, profile: data.profile };
}

export async function updateMyProfile(
  profile: UserProfile,
  accessToken?: string,
): Promise<User> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/profile", accessToken, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    if (!isUser(body)) {
      throw new ApiError("The backend returned an invalid profile.", 502);
    }
    return body;
  }
  const { user, data } = await begin();
  if (profile.photos.length < 1 || profile.photos.length > 6) {
    throw new ApiError("Add 1 to 6 photos.", 400);
  }
  // Users are always giant pandas; only the server decides species.
  data.profile = { ...profile, species: "giant" };
  return { id: user.id, email: user.email, profile: data.profile };
}

// Mock only: the real backend changes the email in Auth0 (Management API) and asks the user to verify it again.
export async function updateEmail(
  email: string,
  accessToken?: string,
): Promise<User> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/email", accessToken, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!isUser(body)) {
      throw new ApiError("The backend returned an invalid account.", 502);
    }
    return body;
  }
  const { user, data } = await begin();
  const next = email.trim();
  if (!isValidEmail(next)) throw new ApiError("Enter a valid email.", 400);
  user.email = next;
  return { id: user.id, email: user.email, profile: data.profile };
}

// Without a token, the mock keeps the local URI as the photo URL.
let photoCounter = 0;
export async function uploadPhoto(
  uri: string,
  accessToken?: string,
): Promise<UserPhoto> {
  if (accessToken) {
    const form = new FormData();
    if (Platform.OS === "web") {
      let response: Response;
      try {
        response = await fetch(uri);
      } catch {
        throw new ApiError("Could not read the selected photo.");
      }
      if (!response.ok)
        throw new ApiError("Could not read the selected photo.");
      form.append("photo", await response.blob(), "profile-photo.jpg");
    } else {
      // React Native FormData accepts URI file parts; DOM TypeScript types do not include that overload.
      const nativeForm = form as FormData & {
        append(
          name: string,
          value: { uri: string; name: string; type: string },
        ): void;
      };
      nativeForm.append("photo", {
        uri,
        name: "profile-photo.jpg",
        type: "image/jpeg",
      });
    }
    const body = await backendJSON("/api/v1/me/photos", accessToken, {
      method: "POST",
      body: form,
    });
    if (!isUserPhoto(body)) {
      throw new ApiError("The backend returned an invalid photo.", 502);
    }
    return body;
  }
  await begin();
  return {
    id: `user-photo-${Date.now()}-${photoCounter++}`,
    url: uri,
    thumbUrl: uri,
    alt: "Your photo",
    source: "user",
  };
}

// Removes the photo from the saved profile; a profile never drops to zero photos.
export async function deletePhoto(
  photoId: string,
  accessToken?: string,
): Promise<User> {
  if (accessToken) {
    const body = await backendJSON(
      `/api/v1/me/photos/${encodeURIComponent(photoId)}`,
      accessToken,
      { method: "DELETE" },
    );
    if (!isUser(body)) {
      throw new ApiError("The backend returned an invalid profile.", 502);
    }
    return body;
  }
  const { user, data } = await begin();
  if (data.profile) {
    const photos = data.profile.photos.filter((p) => p.id !== photoId);
    if (photos.length === 0)
      throw new ApiError("Keep at least one photo.", 400);
    data.profile = { ...data.profile, photos };
  }
  return { id: user.id, email: user.email, profile: data.profile };
}

export async function getPreferences(
  accessToken?: string,
): Promise<DiscoveryPreferences> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/preferences", accessToken);
    if (!isPreferences(body)) {
      throw new ApiError("The backend returned invalid preferences.", 502);
    }
    return body;
  }
  return (await begin()).data.preferences;
}

export async function updatePreferences(
  preferences: DiscoveryPreferences,
  accessToken?: string,
): Promise<DiscoveryPreferences> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/preferences", accessToken, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(preferences),
    });
    if (!isPreferences(body)) {
      throw new ApiError("The backend returned invalid preferences.", 502);
    }
    return body;
  }
  const { data } = await begin();
  data.preferences = preferences;
  return preferences;
}

export async function getPrivacy(
  accessToken?: string,
): Promise<PrivacySettings> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/privacy", accessToken);
    if (!isPrivacy(body)) {
      throw new ApiError("The backend returned invalid privacy settings.", 502);
    }
    return body;
  }
  return (await begin()).data.privacy;
}

export async function updatePrivacy(
  privacy: PrivacySettings,
  accessToken?: string,
): Promise<PrivacySettings> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/privacy", accessToken, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(privacy),
    });
    if (!isPrivacy(body)) {
      throw new ApiError("The backend returned invalid privacy settings.", 502);
    }
    return body;
  }
  const { data } = await begin();
  data.privacy = privacy;
  return privacy;
}

export const STATUS_MAX_LENGTH = 60;

export type MyStatus = { text: string; updatedAt: string };

function isMyStatus(value: unknown): value is { status: MyStatus | null } {
  if (!isRecord(value)) return false;
  const { status } = value;
  return (
    status === null ||
    (isRecord(status) &&
      typeof status.text === "string" &&
      typeof status.updatedAt === "string")
  );
}

export async function getMyStatus(
  accessToken?: string,
): Promise<MyStatus | null> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/status", accessToken);
    if (!isMyStatus(body)) {
      throw new ApiError("The backend returned an invalid note.", 502);
    }
    return body.status;
  }
  return (await begin()).data.status;
}

// Trims the text; empty clears the note.
export async function setMyStatus(
  text: string,
  accessToken?: string,
): Promise<MyStatus | null> {
  const clean = text.trim();
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/status", accessToken, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean }),
    });
    if (!isMyStatus(body)) {
      throw new ApiError("The backend returned an invalid note.", 502);
    }
    return body.status;
  }
  if (clean.length > STATUS_MAX_LENGTH) {
    throw new ApiError("Keep your note to 60 characters.", 400);
  }
  const { data } = await begin();
  data.status = clean
    ? { text: clean, updatedAt: new Date().toISOString() }
    : null;
  return data.status;
}

export async function getNotificationSettings(
  accessToken?: string,
): Promise<NotificationSettings> {
  if (accessToken) {
    const body = await backendJSON(
      "/api/v1/me/notification-settings",
      accessToken,
    );
    if (!isNotificationSettings(body)) {
      throw new ApiError(
        "The backend returned invalid notification settings.",
        502,
      );
    }
    return body;
  }
  return (await begin()).data.notifications;
}

export async function updateNotificationSettings(
  settings: NotificationSettings,
  accessToken?: string,
): Promise<NotificationSettings> {
  if (accessToken) {
    const body = await backendJSON(
      "/api/v1/me/notification-settings",
      accessToken,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      },
    );
    if (!isNotificationSettings(body)) {
      throw new ApiError(
        "The backend returned invalid notification settings.",
        502,
      );
    }
    return body;
  }
  const { data } = await begin();
  data.notifications = settings;
  return settings;
}

// The mock wipes the user's data; the backend also deletes the Auth0 user (Management API).
export async function deleteAccount(accessToken?: string): Promise<void> {
  if (accessToken) {
    await backendJSON("/api/v1/me", accessToken, { method: "DELETE" });
    return;
  }
  const { user } = await begin();
  delete db[user.id];
}

export async function listDiscoverProfiles(
  accessToken?: string,
): Promise<Panda[]> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/discover", accessToken);
    if (!Array.isArray(body) || !body.every(isPanda)) {
      throw new ApiError("The backend returned invalid profiles.", 502);
    }
    rememberPandas(body);
    return body;
  }
  const { data } = await begin();
  const blocked = new Set(data.blocks.map((b) => b.pandaId));
  // Boosted profiles come first.
  return pandas
    .filter((p) => !blocked.has(p.id))
    .map(withMyDistance)
    .sort((a, b) => Number(b.boosted ?? false) - Number(a.boosted ?? false));
}

const limitMessages: Record<UsageKind, string> = {
  likes: "You have used all your likes for today.",
  superLikes: "You have used all your super-likes for today.",
  undos: "You have used your undo for today.",
};

// Counts one use of a daily limit, or throws the 429 the paywall opens on.
// At the daily limit, a bought extra (super-likes, undos) is used instead of the 429.
type Charge = { kind: UsageKind; extra: boolean; resetsAt: string };

function spend(data: UserData, kind: UsageKind): Charge {
  data.usage = currentUsage(data.usage, new Date());
  const charge = (extra: boolean): Charge => ({
    kind,
    extra,
    resetsAt: data.usage.resetsAt,
  });
  if (remaining(data.tier, data.usage, kind) === 0) {
    if (kind === "superLikes" && data.extraSuperLikes > 0) {
      data.extraSuperLikes -= 1;
      return charge(true);
    }
    if (kind === "undos" && data.extraUndos > 0) {
      data.extraUndos -= 1;
      return charge(true);
    }
    throw new ApiError(limitMessages[kind], 429, {
      code: "limit_reached",
      perk: kind,
    });
  }
  data.usage = { ...data.usage, [kind]: data.usage[kind] + 1 };
  return charge(false);
}

// Gives back what a like or super-like cost. A daily count from an earlier day is not refunded: that counter already reset.
function refund(data: UserData, charge: Charge) {
  if (charge.extra) {
    if (charge.kind === "superLikes") data.extraSuperLikes += 1;
    if (charge.kind === "undos") data.extraUndos += 1;
    return;
  }
  data.usage = currentUsage(data.usage, new Date());
  if (data.usage.resetsAt !== charge.resetsAt) return;
  data.usage = {
    ...data.usage,
    [charge.kind]: Math.max(0, data.usage[charge.kind] - 1),
  };
}

// Returns the match, or null when the profile does not exist.
// The mock matches instantly; the backend will only match on a mutual like.
export async function likeProfile(
  pandaId: string,
  options?: LikeOptions,
  accessToken?: string,
): Promise<Match | null> {
  if (accessToken) {
    const body = await backendJSON(
      `/api/v1/discover/${encodeURIComponent(pandaId)}/like`,
      accessToken,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ superLike: options?.superLike ?? false }),
      },
    );
    if (!isRecord(body) || (body.match !== null && !isMatch(body.match))) {
      throw new ApiError("The backend returned an invalid match.", 502);
    }
    return body.match;
  }
  const { data } = await begin();
  if (!pandas.some((p) => p.id === pandaId)) return null;
  const existing = data.matches.find((m) => m.pandaId === pandaId);
  if (existing) return existing;
  data.charges[pandaId] = spend(
    data,
    options?.superLike ? "superLikes" : "likes",
  );
  const created: Match = {
    id: `match-${pandaId}-${Date.now()}`,
    pandaId,
    matchedAt: new Date().toISOString(),
    unreadCount: 0,
    ...(options?.superLike ? { superLike: true } : {}),
  };
  data.matches = [created, ...data.matches];
  return created;
}

export async function passProfile(
  pandaId: string,
  accessToken?: string,
): Promise<void> {
  if (accessToken) {
    await backendJSON(
      `/api/v1/discover/${encodeURIComponent(pandaId)}/pass`,
      accessToken,
      { method: "POST" },
    );
    return;
  }
  await begin();
}

// Takes back a like or pass just made; also drops the match with them. Counts against the daily undo limit, and gives
// back the like or super-like it undoes (the daily count or the bought extra).
export async function undoSwipe(
  pandaId: string,
  accessToken?: string,
): Promise<void> {
  if (accessToken) {
    await backendJSON(
      `/api/v1/discover/${encodeURIComponent(pandaId)}/undo`,
      accessToken,
      { method: "POST" },
    );
    return;
  }
  const { data } = await begin();
  spend(data, "undos");
  const charge = data.charges[pandaId];
  if (charge) {
    delete data.charges[pandaId];
    refund(data, charge);
  }
  for (const match of data.matches.filter((m) => m.pandaId === pandaId)) {
    delete data.threads[match.id];
  }
  data.matches = data.matches.filter((m) => m.pandaId !== pandaId);
}

export async function listMatches(accessToken?: string): Promise<Match[]> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/matches", accessToken);
    if (!Array.isArray(body) || !body.every(isMatch)) {
      throw new ApiError("The backend returned invalid matches.", 502);
    }
    return body.map(withoutPanda);
  }
  return (await begin()).data.matches;
}

export async function deleteMatch(
  matchId: string,
  accessToken?: string,
): Promise<void> {
  if (accessToken) {
    await backendJSON(
      `/api/v1/matches/${encodeURIComponent(matchId)}`,
      accessToken,
      { method: "DELETE" },
    );
    return;
  }
  const { data } = await begin();
  const gone = data.matches.find((m) => m.id === matchId);
  // An unmatched panda never comes back through undo, so its like can no longer be refunded.
  if (gone) delete data.charges[gone.pandaId];
  data.matches = data.matches.filter((m) => m.id !== matchId);
  delete data.threads[matchId];
}

export async function listBlocks(accessToken?: string): Promise<Block[]> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/blocks", accessToken);
    if (!Array.isArray(body) || !body.every(isBlock)) {
      throw new ApiError("The backend returned invalid blocked profiles.", 502);
    }
    return body.map(withoutPanda);
  }
  return (await begin()).data.blocks;
}

// Also deletes any match and chat with them.
export async function blockPanda(
  pandaId: string,
  accessToken?: string,
): Promise<void> {
  if (accessToken) {
    await backendJSON("/api/v1/blocks", accessToken, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pandaId }),
    });
    return;
  }
  const { data } = await begin();
  // After an unblock the panda can be passed and undone again; that undo must not refund this old like.
  delete data.charges[pandaId];
  if (!data.blocks.some((b) => b.pandaId === pandaId)) {
    data.blocks = [
      ...data.blocks,
      { pandaId, blockedAt: new Date().toISOString() },
    ];
  }
  for (const match of data.matches.filter((m) => m.pandaId === pandaId)) {
    delete data.threads[match.id];
  }
  data.matches = data.matches.filter((m) => m.pandaId !== pandaId);
}

// Saves the report (the mock drops it), then blocks.
export async function reportPanda(
  pandaId: string,
  reason: string,
  details?: string,
  accessToken?: string,
): Promise<void> {
  if (details && details.length > maxReportDetails) {
    throw new ApiError(
      `Keep the details under ${maxReportDetails} characters.`,
      400,
    );
  }
  if (accessToken) {
    await backendJSON("/api/v1/reports", accessToken, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pandaId,
        reason,
        ...(details ? { details } : {}),
      }),
    });
    return;
  }
  await blockPanda(pandaId);
}

// The old match and chat stay deleted; the panda can show in Discover again.
export async function unblockPanda(
  pandaId: string,
  accessToken?: string,
): Promise<void> {
  if (accessToken) {
    await backendJSON(
      `/api/v1/blocks/${encodeURIComponent(pandaId)}`,
      accessToken,
      { method: "DELETE" },
    );
    return;
  }
  const { data } = await begin();
  data.blocks = data.blocks.filter((b) => b.pandaId !== pandaId);
}

export async function listMessages(
  matchId: string,
  accessToken?: string,
  since?: string,
): Promise<Message[]> {
  if (accessToken) {
    const query = since ? `?since=${encodeURIComponent(since)}` : "";
    const body = await backendJSON(
      `/api/v1/matches/${encodeURIComponent(matchId)}/messages${query}`,
      accessToken,
    );
    if (!Array.isArray(body) || !body.every(isServerMessage)) {
      throw new ApiError("The backend returned invalid messages.", 502);
    }
    return body.map(toMessage);
  }
  const { data } = await begin();
  return data.threads[matchId] ?? getMessagesForMatch(matchId);
}

const giftWalletKey = {
  bamboo: "bamboo",
  lantern: "lanterns",
  flute: "flutes",
} as const;
// Takes a gift out of the wallet: 400 when it is unknown or the wallet is short. Call it once everything else is checked.
function spendGift(data: UserData, gift: Gift) {
  // includes, not a lookup: "toString" would find an inherited key.
  if (
    !giftKinds.includes(gift.kind) ||
    !Number.isInteger(gift.count) ||
    gift.count < 1 ||
    gift.count > MAX_GIFT_COUNT
  ) {
    throw new ApiError("Unknown gift.", 400);
  }
  const key = giftWalletKey[gift.kind];
  if (data[key] < gift.count) {
    throw new ApiError(
      data[key] < 1
        ? `You don't have any ${giftNames[gift.kind].many} left.`
        : `You only have ${data[key]} ${giftNames[gift.kind][data[key] === 1 ? "one" : "many"]}.`,
      400,
    );
  }
  data[key] -= gift.count;
}

// clientId makes a retry safe: the same (matchId, clientId) returns the message already stored.
export async function sendMessage(
  matchId: string,
  text: string,
  clientId: string,
  { photos, gift, gif }: MessageExtras = {},
  accessToken?: string,
): Promise<Message> {
  if (accessToken) {
    const uploaded = photos
      ? await Promise.all(
          photos.map((photo) =>
            uploadChatPhoto(matchId, photo.uri, accessToken),
          ),
        )
      : undefined;
    const body = await backendJSON(
      `/api/v1/matches/${encodeURIComponent(matchId)}/messages`,
      accessToken,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          clientId,
          ...(uploaded ? { photos: uploaded } : {}),
          ...(gift ? { gift } : {}),
          ...(gif ? { gif } : {}),
        }),
      },
    );
    if (!isServerMessage(body)) {
      throw new ApiError("The backend returned an invalid message.", 502);
    }
    return toMessage(body);
  }
  const { data } = await begin();
  if (Math.random() < mockFailRate) throw new ApiError("Could not send.", 503);
  const match = data.matches.find((m) => m.id === matchId);
  if (!match) throw new ApiError("This chat no longer exists.", 404);
  const thread = data.threads[matchId] ?? getMessagesForMatch(matchId);
  const id = `msg-${matchId}-${clientId}`;
  const existing = thread.find((m) => m.id === id);
  if (existing) return existing;
  if (gift && (text.trim() || photos?.length || gif)) {
    throw new ApiError("A gift can't go with text, photos or a GIF.", 400);
  }
  if (gif && photos?.length) {
    throw new ApiError("A message can't have photos and a GIF.", 400);
  }
  if (gif && !isSentGif(gif)) throw new ApiError(INVALID_GIF_MESSAGE, 400);
  if (gift) spendGift(data, gift);
  const now = new Date().toISOString();
  const message: Message = {
    id,
    matchId,
    sender: "me",
    text,
    ...(photos?.length ? { photos } : {}),
    ...(gift ? { gift } : {}),
    ...(gif ? { gif } : {}),
    sentAt: now,
    read: false,
    status: "sent",
  };
  data.threads[matchId] = [...thread, message];
  data.matches = data.matches.map((m) =>
    m.id === matchId
      ? {
          ...m,
          lastMessage: messagePreview(text, photos?.length ?? 0, gift, gif),
          lastMessageAt: now,
        }
      : m,
  );
  return message;
}

// A multipart form with the picked photo as its `photo` field (web reads the file, phones hand over the uri).
async function photoForm(uri: string, fileName: string): Promise<FormData> {
  const form = new FormData();
  if (Platform.OS === "web") {
    let response: Response;
    try {
      response = await fetch(uri);
    } catch {
      throw new ApiError("Could not read the selected photo.");
    }
    if (!response.ok) throw new ApiError("Could not read the selected photo.");
    form.append("photo", await response.blob(), fileName);
  } else {
    const nativeForm = form as FormData & {
      append(
        name: string,
        value: { uri: string; name: string; type: string },
      ): void;
    };
    nativeForm.append("photo", { uri, name: fileName, type: "image/jpeg" });
  }
  return form;
}

export async function uploadChatPhoto(
  matchId: string,
  uri: string,
  accessToken: string,
): Promise<{ url: string; width: number; height: number }> {
  const form = await photoForm(uri, "chat-photo.jpg");
  const body = await backendJSON(
    `/api/v1/matches/${encodeURIComponent(matchId)}/messages/photos`,
    accessToken,
    { method: "POST", body: form },
  );
  if (!isServerChatPhoto(body)) {
    throw new ApiError("The backend returned an invalid photo.", 502);
  }
  return body;
}

// Backend only: the bot in this chat answers the latest message and the server stores the reply.
// Without a backend the store asks the app's own route instead (api/chat.ts).
export async function requestBotReply(
  matchId: string,
  accessToken: string,
): Promise<Message> {
  const body = await backendJSON(
    `/api/v1/matches/${encodeURIComponent(matchId)}/reply`,
    accessToken,
    { method: "POST" },
  );
  if (!isServerMessage(body)) {
    throw new ApiError("The backend returned an invalid reply.", 502);
  }
  return toMessage(body);
}

export async function markMatchRead(
  matchId: string,
  accessToken?: string,
): Promise<void> {
  if (accessToken) {
    await backendJSON(
      `/api/v1/matches/${encodeURIComponent(matchId)}/read`,
      accessToken,
      { method: "POST" },
    );
    return;
  }
}

function toSubscription(data: UserData, now: Date): Subscription {
  data.usage = currentUsage(data.usage, now);
  return {
    tier: data.tier,
    renewsAt: data.renewsAt,
    usage: data.usage,
    boost: data.boost,
  };
}

export async function getSubscription(
  accessToken?: string,
): Promise<Subscription> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/subscription", accessToken);
    if (!isSubscription(body)) {
      throw new ApiError("The backend returned an invalid subscription.", 502);
    }
    return body;
  }
  return toSubscription((await begin()).data, new Date());
}

// Mock backend: switches the plan. The app calls it after a paid Mollie test payment, or for Cancel (back to Free). The renewal date is one month out.
export async function updateSubscription(tier: TierId): Promise<Subscription> {
  const { data } = await begin();
  const now = new Date();
  // An upgrade pays the new plan's monthly bamboo (the backend does this on each renewal too); a downgrade pays nothing.
  if (tierIds.indexOf(tier) > tierIds.indexOf(data.tier))
    data.bamboo += monthlyBonus[tier];
  data.tier = tier;
  data.renewsAt = tier === "free" ? null : addMonth(now).toISOString();
  return toSubscription(data, now);
}

// Premium: your profile is shown first to others for 30 minutes (the mock only stores the times), once a week.
export async function startBoost(accessToken?: string): Promise<Subscription> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/boost", accessToken, {
      method: "POST",
    });
    if (!isSubscription(body)) {
      throw new ApiError("The backend returned an invalid subscription.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const now = new Date();
  if (!tierHasPerk(data.tier, "boost")) {
    throw new ApiError("Boost is a Bamboo Premium perk.", 403, {
      code: "upgrade_required",
      perk: "boost",
    });
  }
  const { phase, msLeft } = boostPhase(data.boost, now);
  if (phase !== "ready") {
    throw new ApiError(
      phase === "active"
        ? "Your boost is already running."
        : `Your next boost is ready in ${formatCountdown(msLeft)}.`,
      429,
      { code: "limit_reached", perk: "boost" },
    );
  }
  data.boost = {
    activeUntil: new Date(now.getTime() + BOOST_DURATION_MS).toISOString(),
    availableAt: new Date(now.getTime() + BOOST_COOLDOWN_MS).toISOString(),
  };
  return toSubscription(data, now);
}

// Mock only: pandas that "liked" the user until they match or are blocked.
const likedMeIds = ["p2", "p4", "p6", "p8"];

// Without "See who liked you" only the count comes back.
export async function getLikesReceived(
  accessToken?: string,
): Promise<LikesReceived> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/likes-received", accessToken);
    if (
      !isRecord(body) ||
      typeof body.count !== "number" ||
      !Array.isArray(body.pandas) ||
      !body.pandas.every(isPanda)
    ) {
      throw new ApiError("The backend returned invalid likes.", 502);
    }
    rememberPandas(body.pandas);
    return { count: body.count, pandas: body.pandas };
  }
  const { data } = await begin();
  const hidden = new Set([
    ...data.matches.map((m) => m.pandaId),
    ...data.blocks.map((b) => b.pandaId),
  ]);
  const liked = pandas
    .filter(
      (p) =>
        (likedMeIds.includes(p.id) || data.superLikedBy.includes(p.id)) &&
        !hidden.has(p.id),
    )
    .map(withMyDistance);
  return {
    count: liked.length,
    pandas:
      tierHasPerk(data.tier, "whoLikedYou") ||
      isFluteActive(data.likesUnlockedUntil, new Date())
        ? liked
        : [],
  };
}

const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function toWallet(data: UserData, now: Date): Wallet {
  const claimable = data.claimedOn !== localDate(now);
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return {
    coins: data.coins,
    bamboo: data.bamboo,
    lanterns: data.lanterns,
    flutes: data.flutes,
    likesUnlockedUntil: isFluteActive(data.likesUnlockedUntil, now)
      ? data.likesUnlockedUntil
      : null,
    extraSuperLikes: data.extraSuperLikes,
    extraUndos: data.extraUndos,
    nextDailyClaimAt: claimable ? null : next.toISOString(),
  };
}

// Mock only: there are no other real users, so a panda unlocks each of my coin-priced posts every FAN_UNLOCK_MS after it
// was posted, up to MAX_FAN_UNLOCKS. Settled lazily, each unlock credited once. The real backend credits on a real unlock.
const FAN_UNLOCK_MS = 90_000;
const MAX_FAN_UNLOCKS = 6;

function settleFanUnlocks(data: UserData, now: Date) {
  for (const post of data.mood.posts) {
    if (post.coinPrice === undefined) continue;
    const fans = (data.earnings.fans[post.id] ??= []);
    const due = Math.min(
      MAX_FAN_UNLOCKS,
      Math.floor(
        (now.getTime() - new Date(post.postedAt).getTime()) / FAN_UNLOCK_MS,
      ),
    );
    for (const panda of pandas) {
      if (fans.length >= due) break;
      if (fans.includes(panda.id) || isBlocked(data, panda.id)) continue;
      fans.push(panda.id);
      const share = creatorShare(post.coinPrice);
      data.coins += share;
      data.earnings.total += share;
      pushEvent(data, {
        kind: "earnings",
        createdAt: now.toISOString(),
        postId: post.id,
        pandaId: panda.id,
        coins: share,
      });
    }
  }
}

function pushEvent(
  data: UserData,
  event: Omit<AppNotification, "id">,
): AppNotification {
  const created = {
    ...event,
    id: `n-${String(++data.feedSeq).padStart(6, "0")}`,
  };
  data.feed.push(created);
  return created;
}

// Mock only: there are no other real users, so a panda super-likes me 2 minutes after this data began and one matches
// with me ("liked you back") at 3, then they alternate every 5 minutes: 3 of each at most. The real backend sends real events.
const MINUTE_MS = 60_000;
const ACTIVITY_SLOTS = 6;
const activityOffset = (slot: number) =>
  (slot === 0 ? 2 : slot === 1 ? 3 : 3 + (slot - 1) * 5) * MINUTE_MS;

// The simulated events due by `untilMs`, with the pandas they would involve; changes nothing.
function planActivity(data: UserData, untilMs: number) {
  const taken = new Set([
    ...data.matches.map((m) => m.pandaId),
    ...data.blocks.map((b) => b.pandaId),
    ...data.superLikedBy,
  ]);
  const plan: {
    kind: "superLike" | "match";
    pandaId: string;
    at: number;
  }[] = [];
  for (let slot = data.activityDone; slot < ACTIVITY_SLOTS; slot++) {
    const at = data.createdAt + activityOffset(slot);
    if (at > untilMs) break;
    const kind = slot % 2 === 0 ? "superLike" : "match";
    const pool = pandas.filter(
      (p) =>
        !taken.has(p.id) && (kind === "match" || !likedMeIds.includes(p.id)),
    );
    // A match gets an AI panda when there is one, so the chat answers.
    const panda =
      (kind === "match" ? pool.find((p) => p.kind === "ai") : undefined) ??
      pool[0];
    if (!panda) break;
    taken.add(panda.id);
    plan.push({ kind, pandaId: panda.id, at });
  }
  return plan;
}

function settleActivity(data: UserData, now: Date) {
  const plan = planActivity(data, now.getTime());
  for (const { kind, pandaId, at } of plan) {
    const createdAt = new Date(at).toISOString();
    if (kind === "superLike") {
      data.superLikedBy.push(pandaId);
      pushEvent(data, { kind, createdAt, pandaId });
    } else {
      const match: Match = {
        id: `match-${pandaId}-${at}`,
        pandaId,
        matchedAt: createdAt,
        unreadCount: 0,
      };
      data.matches = [match, ...data.matches];
      pushEvent(data, { kind, createdAt, pandaId, matchId: match.id });
    }
  }
  data.activityDone += plan.length;
}

const notificationKinds = new Set([
  "match",
  "message",
  "earnings",
  "superLike",
]);
const optional = (value: unknown, type: "string" | "number") =>
  value === undefined || typeof value === type;

function isAppNotification(value: unknown): value is AppNotification {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.kind === "string" &&
    notificationKinds.has(value.kind) &&
    typeof value.createdAt === "string" &&
    optional(value.pandaId, "string") &&
    optional(value.matchId, "string") &&
    optional(value.postId, "string") &&
    optional(value.coins, "number") &&
    optional(value.count, "number") &&
    optional(value.preview, "string")
  );
}

// GET /me/notifications?after=<id>: events newer than `after`, oldest first.
export async function listNotifications(
  after?: string,
  accessToken?: string,
): Promise<AppNotification[]> {
  if (accessToken) {
    const query = after ? `?after=${encodeURIComponent(after)}` : "";
    const body = await backendJSON(
      `/api/v1/me/notifications${query}`,
      accessToken,
    );
    if (!Array.isArray(body) || !body.every(isAppNotification)) {
      throw new ApiError("The backend returned invalid notifications.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const now = new Date();
  settleFanUnlocks(data, now);
  settleActivity(data, now);
  return data.feed.filter((n) => !after || n.id > after);
}

// Mock only (the phone's background scheduler; not in the api contract): the events that would happen from now to `untilMs`
// (epoch ms), without creating them. Message events are not predictable and are left out.
export async function upcomingNotifications(
  untilMs: number,
  accessToken?: string,
): Promise<AppNotification[]> {
  // The backend pushes real events instead.
  if (accessToken) return [];
  const { data } = await begin();
  const now = Date.now();
  const upcoming: AppNotification[] = [];
  for (const post of data.mood.posts) {
    if (post.coinPrice === undefined) continue;
    const fans = [...(data.earnings.fans[post.id] ?? [])];
    for (let n = fans.length + 1; n <= MAX_FAN_UNLOCKS; n++) {
      const at = Math.max(
        new Date(post.postedAt).getTime() + n * FAN_UNLOCK_MS,
        now + 1000,
      );
      if (at > untilMs) break;
      const panda = pandas.find(
        (p) => !fans.includes(p.id) && !isBlocked(data, p.id),
      );
      if (!panda) break;
      fans.push(panda.id);
      upcoming.push({
        id: `upcoming-${post.id}-${n}`,
        kind: "earnings",
        createdAt: new Date(at).toISOString(),
        postId: post.id,
        pandaId: panda.id,
        coins: creatorShare(post.coinPrice),
      });
    }
  }
  for (const { kind, pandaId, at } of planActivity(data, untilMs)) {
    upcoming.push({
      id: `upcoming-${kind}-${at}`,
      kind,
      createdAt: new Date(Math.max(at, now + 1000)).toISOString(),
      pandaId,
      // The id the match gets once it is settled.
      ...(kind === "match" ? { matchId: `match-${pandaId}-${at}` } : {}),
    });
  }
  return upcoming.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// POST /me/push-tokens: this phone's Expo push token, so the backend can push the feed's events and messages.
export async function registerPushToken(
  token: string,
  platform: "ios" | "android",
  accessToken: string,
): Promise<void> {
  await backendJSON("/api/v1/me/push-tokens", accessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, platform }),
  });
}

export async function getWallet(accessToken?: string): Promise<Wallet> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/wallet", accessToken);
    if (!isWallet(body)) {
      throw new ApiError("The backend returned an invalid wallet.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const now = new Date();
  settleFanUnlocks(data, now);
  settleActivity(data, now);
  return toWallet(data, now);
}

// My coin-priced posts, newest first, with what their unlocks earned.
export async function getMyEarnings(
  accessToken?: string,
): Promise<CreatorEarnings> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/earnings", accessToken);
    if (
      !isRecord(body) ||
      typeof body.sharePercent !== "number" ||
      typeof body.totalCoins !== "number" ||
      !Array.isArray(body.posts) ||
      !body.posts.every(
        (p) =>
          isRecord(p) &&
          typeof p.postId === "string" &&
          typeof p.caption === "string" &&
          (p.photoUrl === undefined || typeof p.photoUrl === "string") &&
          typeof p.coinPrice === "number" &&
          typeof p.unlocks === "number" &&
          typeof p.coins === "number",
      )
    ) {
      throw new ApiError("The backend returned invalid earnings.", 502);
    }
    return body as CreatorEarnings;
  }
  const { data } = await begin();
  settleFanUnlocks(data, new Date());
  const posts = data.mood.posts
    .filter((p) => p.coinPrice !== undefined)
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt))
    .map((p) => {
      const coinPrice = p.coinPrice ?? 0;
      const unlocks = data.earnings.fans[p.id]?.length ?? 0;
      return {
        postId: p.id,
        caption: p.caption,
        photoUrl: p.media.kind === "photo" ? p.media.photo.url : undefined,
        coinPrice,
        unlocks,
        coins: unlocks * creatorShare(coinPrice),
      };
    });
  return {
    sharePercent: CREATOR_SHARE_PERCENT,
    totalCoins: data.earnings.total,
    posts,
  };
}

// Mock only: the demo account starts with some bamboo and coins (once).
export function seedBamboo(amount: number, coins = 0) {
  const { data } = requireData();
  if (data.seeded) return;
  data.seeded = true;
  data.bamboo += amount;
  data.coins += coins;
}

// One free claim per local calendar day.
export async function claimDailyBamboo(accessToken?: string): Promise<Wallet> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/wallet/daily", accessToken, {
      method: "POST",
    });
    if (!isWallet(body)) {
      throw new ApiError("The backend returned an invalid wallet.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const now = new Date();
  if (data.claimedOn === localDate(now)) {
    throw new ApiError("You already claimed today. Come back tomorrow.", 409);
  }
  data.claimedOn = localDate(now);
  data.bamboo += DAILY_BAMBOO;
  return toWallet(data, now);
}

// Spends bamboo on extras that are used once the daily tier limit is reached.
export async function buyItem(
  itemId: string,
  accessToken?: string,
): Promise<Wallet> {
  if (accessToken) {
    const body = await walletSpend("/api/v1/me/wallet/purchases", accessToken, {
      itemId,
    });
    if (!isWallet(body)) {
      throw new ApiError("The backend returned an invalid wallet.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const item = itemById(itemId);
  if (!item) throw new ApiError("Unknown item.", 400);
  if (data.bamboo < item.cost) throw new ApiError("Not enough bamboo.", 400);
  data.bamboo -= item.cost;
  if (item.kind === "superLikes") data.extraSuperLikes += item.quantity;
  else data.extraUndos += item.quantity;
  return toWallet(data, new Date());
}

// Spends coins on bamboo, a lantern or a flute.
export async function exchange(
  itemId: string,
  accessToken?: string,
): Promise<Wallet> {
  if (accessToken) {
    const body = await walletSpend("/api/v1/me/wallet/exchange", accessToken, {
      itemId,
    });
    if (!isWallet(body)) {
      throw new ApiError("The backend returned an invalid wallet.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const item = exchangeById(itemId);
  if (!item) throw new ApiError("Unknown item.", 400);
  if (data.coins < item.cost) throw new ApiError("Not enough coins.", 400);
  data.coins -= item.cost;
  if (item.kind === "bamboo") data.bamboo += item.quantity;
  else if (item.kind === "lantern") data.lanterns += item.quantity;
  else data.flutes += item.quantity;
  return toWallet(data, new Date());
}

// Uses a lantern: a 30-minute boost on any plan. Lighting one while a boost runs extends it; Premium's weekly cooldown is untouched.
export async function lightLantern(
  accessToken?: string,
): Promise<Subscription> {
  if (accessToken) {
    const body = await walletSpend("/api/v1/me/wallet/lantern", accessToken);
    if (!isSubscription(body)) {
      throw new ApiError("The backend returned an invalid subscription.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const now = new Date();
  if (data.lanterns < 1) throw new ApiError("You have no lanterns.", 400);
  const running = data.boost.activeUntil
    ? new Date(data.boost.activeUntil).getTime()
    : 0;
  data.lanterns -= 1;
  data.boost = {
    ...data.boost,
    activeUntil: new Date(
      Math.max(running, now.getTime()) + BOOST_DURATION_MS,
    ).toISOString(),
  };
  return toSubscription(data, now);
}

// Uses a flute: see who liked you for 24 hours on any plan. One at a time (409 while it plays).
export async function playFlute(accessToken?: string): Promise<Wallet> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/me/wallet/flute", accessToken, {
      method: "POST",
    });
    if (!isWallet(body)) {
      throw new ApiError("The backend returned an invalid wallet.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const now = new Date();
  if (data.flutes < 1) throw new ApiError("You have no flutes.", 400);
  if (isFluteActive(data.likesUnlockedUntil, now)) {
    throw new ApiError("Your flute is already playing.", 409);
  }
  data.flutes -= 1;
  data.likesUnlockedUntil = new Date(
    now.getTime() + FLUTE_DURATION_MS,
  ).toISOString();
  return toWallet(data, now);
}

// Mock backend: credits a pack after a paid Mollie test payment; the same paymentId never pays twice.
// Security note: the client calling this after "paid" can be faked; the real backend must credit it itself from Mollie's webhook.
export async function creditCoinPack(
  packId: string,
  paymentId?: string,
): Promise<Wallet> {
  const { data } = await begin();
  if (!isPackId(packId)) throw new ApiError("Unknown pack.", 400);
  if (!paymentId || !data.creditedPayments.has(paymentId)) {
    data.coins += packById(packId).coins;
    if (paymentId) data.creditedPayments.add(paymentId);
  }
  return toWallet(data, new Date());
}

// Bamboon feed (mock): seeded posts and comments plus this user's likes, unlocks and comments.
const isBlocked = (data: UserData, pandaId: string) =>
  data.blocks.some((b) => b.pandaId === pandaId);

function visibleComments(data: UserData, postId: string): MoodComment[] {
  const own = data.mood.comments.filter((c) => c.postId === postId);
  const seeded = moodCommentSeeds.filter(
    (c) => c.postId === postId && !isBlocked(data, c.authorId),
  );
  const all = [...own, ...seeded]
    .map((c) => ({ ...c, likedByMe: data.mood.likedComments.has(c.id) }))
    // The stored count is other people's likes; mine is added on top.
    .map((c) => (c.likedByMe ? { ...c, likeCount: c.likeCount + 1 } : c));
  // A reply stays only with its parent (a blocked author's comment takes its replies away).
  const ids = new Set(all.map((c) => c.id));
  return all
    .filter((c) => !c.parentId || ids.has(c.parentId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function findPost(data: UserData, postId: string): MoodPostSeed {
  const post =
    data.mood.posts.find((p) => p.id === postId) ??
    moodPostSeeds.find((p) => p.id === postId);
  if (!post) throw new ApiError("Post not found.", 404);
  return post;
}

function toMoodPost(data: UserData, postId: string): MoodPost {
  const seed = findPost(data, postId);
  const liked = data.mood.likedPosts.has(seed.id);
  return {
    ...seed,
    likeCount: seed.likeCount + (liked ? 1 : 0),
    likedByMe: liked,
    commentCount: visibleComments(data, seed.id).length,
    // Your own post is always open to you.
    locked:
      !isOwnPost(seed) &&
      isPostLocked(seed, data.tier, data.mood.unlockedPosts.has(seed.id)),
  };
}

// Newest first, your own posts included; posts by blocked pandas are left out.
export async function listMoodPosts(accessToken?: string): Promise<MoodPost[]> {
  if (accessToken) {
    const body = await backendJSON("/api/v1/mood/posts", accessToken);
    if (!Array.isArray(body)) {
      throw new ApiError("The backend returned an invalid feed.", 502);
    }
    return body.map(backendPost);
  }
  const { data } = await begin();
  return [...data.mood.posts, ...moodPostSeeds]
    .filter((p) => !isBlocked(data, p.pandaId))
    .map((p) => toMoodPost(data, p.id))
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}

let ownPostCounter = 0;

// One photo (a chat-sized, validated data URL), a caption and an optional paywall (a coin price and/or a plan).
export async function createMoodPost(
  input: {
    photo: ChatPhoto;
    caption: string;
    coinPrice?: number;
    requiredTier?: PaidTier;
  },
  accessToken?: string,
): Promise<MoodPost> {
  if (accessToken) {
    if (!input.photo?.uri) throw new ApiError("Add a photo.", 400);
    const form = await photoForm(input.photo.uri, "post-photo.jpg");
    form.append("caption", input.caption.trim());
    if (input.coinPrice !== undefined) {
      form.append("coinPrice", String(input.coinPrice));
    }
    if (input.requiredTier) form.append("requiredTier", input.requiredTier);
    return backendPost(
      await backendJSON("/api/v1/mood/posts", accessToken, {
        method: "POST",
        body: form,
      }),
    );
  }
  const { data } = await begin();
  const caption = input.caption.trim();
  const problem = newPostError({
    hasPhoto: isValidImageDataUrl(input.photo?.dataUrl),
    caption,
    coinPrice: input.coinPrice,
    requiredTier: input.requiredTier,
  });
  if (problem) throw new ApiError(problem, 400);
  const url = input.photo.dataUrl ?? "";
  const post: MoodPostSeed = {
    id: `mp-me-${Date.now()}-${++ownPostCounter}`,
    pandaId: OWN_ID,
    caption,
    media: {
      kind: "photo",
      photo: {
        id: `mpp-${ownPostCounter}`,
        url,
        thumbUrl: url,
        alt: caption || "Your BamBOOning post",
        source: "user",
      },
    },
    postedAt: new Date().toISOString(),
    likeCount: 0,
    ...(input.requiredTier ? { requiredTier: input.requiredTier } : {}),
    ...(input.coinPrice !== undefined ? { coinPrice: input.coinPrice } : {}),
  };
  data.mood.posts.push(post);
  return toMoodPost(data, post.id);
}

// Only your own posts; its comments go with it.
export async function deleteMoodPost(
  postId: string,
  accessToken?: string,
): Promise<void> {
  if (accessToken) {
    await backendJSON(postPath(postId), accessToken, { method: "DELETE" });
    return;
  }
  const { data } = await begin();
  const own = data.mood.posts.find((p) => p.id === postId);
  if (!own) {
    findPost(data, postId);
    throw new ApiError("You can only delete your own posts.", 403);
  }
  data.mood.posts = data.mood.posts.filter((p) => p.id !== postId);
  data.mood.comments = data.mood.comments.filter((c) => c.postId !== postId);
  data.mood.likedPosts.delete(postId);
  data.mood.unlockedPosts.delete(postId);
}

export async function setMoodPostLiked(
  postId: string,
  liked: boolean,
  accessToken?: string,
): Promise<MoodPost> {
  if (accessToken) {
    return backendPost(
      await backendJSON(`${postPath(postId)}/like`, accessToken, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liked }),
      }),
    );
  }
  const { data } = await begin();
  const post = toMoodPost(data, postId);
  if (liked) data.mood.likedPosts.add(post.id);
  else data.mood.likedPosts.delete(post.id);
  return toMoodPost(data, postId);
}

// Pays the coin price; paying twice costs nothing.
export async function unlockMoodPost(
  postId: string,
  accessToken?: string,
): Promise<Wallet> {
  if (accessToken) {
    const body = await backendJSON(`${postPath(postId)}/unlock`, accessToken, {
      method: "POST",
    });
    if (!isWallet(body)) {
      throw new ApiError("The backend returned an invalid wallet.", 502);
    }
    return body;
  }
  const { data } = await begin();
  const post = toMoodPost(data, postId);
  // A post the plan already opens is never charged for.
  if (post.locked && !data.mood.unlockedPosts.has(post.id)) {
    const problem = coinUnlockError(post, data.coins);
    if (problem) throw new ApiError(problem, 400);
    data.coins -= post.coinPrice ?? 0;
    data.mood.unlockedPosts.add(post.id);
  }
  return toWallet(data, new Date());
}

export async function listMoodComments(
  postId: string,
  accessToken?: string,
): Promise<MoodComment[]> {
  if (accessToken) {
    const body = await backendJSON(`${postPath(postId)}/comments`, accessToken);
    if (!Array.isArray(body)) {
      throw new ApiError("The backend returned invalid comments.", 502);
    }
    return body.map(backendComment);
  }
  const { data } = await begin();
  if (toMoodPost(data, postId).locked) {
    throw new ApiError("Unlock this post to see its comments.", 403);
  }
  return visibleComments(data, postId);
}

// Comments on a locked post are refused; the same clientId never posts twice.
export async function addMoodComment(
  postId: string,
  input: {
    text?: string;
    gif?: SentGif;
    gift?: Gift;
    // Id of the comment or reply the user tapped Reply on.
    replyTo?: string;
    clientId: string;
  },
  accessToken?: string,
): Promise<MoodComment> {
  if (accessToken) {
    return backendComment(
      await backendJSON(`${postPath(postId)}/comments`, accessToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
    );
  }
  const { data } = await begin();
  // A retry with the same clientId returns what was stored, before anything else is checked (so a lost response never pays twice).
  const id = `me-${input.clientId}`;
  const existing = data.mood.comments.find((c) => c.id === id);
  if (existing) return existing;
  const post = toMoodPost(data, postId);
  if (post.locked) throw new ApiError("Unlock this post to comment.", 403);
  const text = (input.text ?? "").trim();
  if (input.gif !== undefined && !isSentGif(input.gif)) {
    throw new ApiError(INVALID_GIF_MESSAGE, 400);
  }
  if (!text && !input.gif && !input.gift)
    throw new ApiError("Write a comment first.", 400);
  if (text.length > MAX_COMMENT_LENGTH) {
    throw new ApiError(
      `Keep comments under ${MAX_COMMENT_LENGTH} characters.`,
      400,
    );
  }
  // The reply attaches to the top-level comment above the tapped one and remembers who was tapped.
  let reply: { parentId: string; replyToAuthorId: string } | undefined;
  if (input.replyTo !== undefined) {
    const target = visibleComments(data, postId).find(
      (c) => c.id === input.replyTo,
    );
    if (!target) throw new ApiError("That comment is gone.", 404);
    reply = {
      parentId: threadParentId(target),
      replyToAuthorId: target.authorId,
    };
  }
  // The tip leaves the wallet once per clientId; the creator receives nothing in the mock.
  if (input.gift) spendGift(data, input.gift);
  const comment: MoodComment = {
    id,
    postId,
    authorId: "me",
    text,
    ...(input.gif ? { gif: input.gif } : {}),
    ...(input.gift ? { gift: input.gift } : {}),
    ...(reply ?? {}),
    createdAt: new Date().toISOString(),
    likeCount: 0,
    likedByMe: false,
  };
  data.mood.comments.push(comment);
  return comment;
}

export async function setMoodCommentLiked(
  commentId: string,
  liked: boolean,
  accessToken?: string,
): Promise<void> {
  if (accessToken) {
    await backendJSON(
      `/api/v1/mood/comments/${encodeURIComponent(commentId)}/like`,
      accessToken,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liked }),
      },
    );
    return;
  }
  const { data } = await begin();
  const known =
    data.mood.comments.some((c) => c.id === commentId) ||
    moodCommentSeeds.some((c) => c.id === commentId);
  if (!known) throw new ApiError("Comment not found.", 404);
  if (liked) data.mood.likedComments.add(commentId);
  else data.mood.likedComments.delete(commentId);
}
