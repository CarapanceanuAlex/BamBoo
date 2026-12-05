// Mock stand-in for the colleague's Neon backend: same async shape as the future REST calls, so only this folder changes then.
import { getMessagesForMatch, initialMatches, pandas } from "../data";
import { defaultFilters } from "../filters";
import type {
  Block,
  Coords,
  DiscoveryPreferences,
  LikeOptions,
  Match,
  Message,
  NotificationSettings,
  Panda,
  PrivacySettings,
  User,
  UserPhoto,
  UserProfile,
} from "../types";

// Share of sendMessage calls that fail on purpose. Raise it (e.g. 0.3) to test "Failed — tap to retry".
const mockFailRate = 0;
const mockDelayMs = 300;

const delay = () => new Promise((resolve) => setTimeout(resolve, mockDelayMs));

// Thrown for expected failures; the message is safe to show to the user. status mirrors an HTTP status.
export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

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
  blocks: Block[];
};

const db: Record<string, UserData> = {};
let apiUser: ApiUser | null = null;

// The real backend reads the user from the Bearer token; the mock is told who it is instead.
export function setApiUser(id: string | null, email = "") {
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
    notifications: { newMatches: true, messages: true, superLikes: true },
    blocks: [],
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
function haversineKm(a: Coords, b: Coords): number {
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

// The logged-in user; the profile stays null until setup is done.
export async function getMe(): Promise<User> {
  const { user, data } = await begin();
  return { id: user.id, email: user.email, profile: data.profile };
}

export async function updateMyProfile(profile: UserProfile): Promise<User> {
  const { user, data } = await begin();
  if (profile.photos.length < 1 || profile.photos.length > 6) {
    throw new ApiError("Add 1 to 6 photos.", 400);
  }
  // Users are always giant pandas; only the server decides species.
  data.profile = { ...profile, species: "giant" };
  return { id: user.id, email: user.email, profile: data.profile };
}

// Mock only: a real backend picks the unique id and stores the file; the mock keeps the local uri as the url.
let photoCounter = 0;
export async function uploadPhoto(uri: string): Promise<UserPhoto> {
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
export async function deletePhoto(photoId: string): Promise<User> {
  const { user, data } = await begin();
  if (data.profile) {
    const photos = data.profile.photos.filter((p) => p.id !== photoId);
    if (photos.length === 0)
      throw new ApiError("Keep at least one photo.", 400);
    data.profile = { ...data.profile, photos };
  }
  return { id: user.id, email: user.email, profile: data.profile };
}

export async function getPreferences(): Promise<DiscoveryPreferences> {
  return (await begin()).data.preferences;
}

export async function updatePreferences(
  preferences: DiscoveryPreferences,
): Promise<DiscoveryPreferences> {
  const { data } = await begin();
  data.preferences = preferences;
  return preferences;
}

export async function getPrivacy(): Promise<PrivacySettings> {
  return (await begin()).data.privacy;
}

export async function updatePrivacy(
  privacy: PrivacySettings,
): Promise<PrivacySettings> {
  const { data } = await begin();
  data.privacy = privacy;
  return privacy;
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  return (await begin()).data.notifications;
}

export async function updateNotificationSettings(
  settings: NotificationSettings,
): Promise<NotificationSettings> {
  const { data } = await begin();
  data.notifications = settings;
  return settings;
}

// The mock wipes the user's data; the backend also deletes the Auth0 user (Management API).
export async function deleteAccount(): Promise<void> {
  const { user } = await begin();
  delete db[user.id];
}

export async function listDiscoverProfiles(): Promise<Panda[]> {
  const { data } = await begin();
  const blocked = new Set(data.blocks.map((b) => b.pandaId));
  return pandas.filter((p) => !blocked.has(p.id)).map(withMyDistance);
}

// Returns the match, or null when the profile does not exist.
// The mock matches instantly; the backend will only match on a mutual like.
export async function likeProfile(
  pandaId: string,
  options?: LikeOptions,
): Promise<Match | null> {
  const { data } = await begin();
  if (!pandas.some((p) => p.id === pandaId)) return null;
  const existing = data.matches.find((m) => m.pandaId === pandaId);
  if (existing) return existing;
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

export async function listMatches(): Promise<Match[]> {
  return (await begin()).data.matches;
}

export async function deleteMatch(matchId: string): Promise<void> {
  const { data } = await begin();
  data.matches = data.matches.filter((m) => m.id !== matchId);
  delete data.threads[matchId];
}

export async function listBlocks(): Promise<Block[]> {
  return (await begin()).data.blocks;
}

// Also deletes any match and chat with them.
export async function blockPanda(pandaId: string): Promise<void> {
  const { data } = await begin();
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
  _reason: string,
): Promise<void> {
  await blockPanda(pandaId);
}

// The old match and chat stay deleted; the panda can show in Discover again.
export async function unblockPanda(pandaId: string): Promise<void> {
  const { data } = await begin();
  data.blocks = data.blocks.filter((b) => b.pandaId !== pandaId);
}

export async function listMessages(matchId: string): Promise<Message[]> {
  const { data } = await begin();
  return data.threads[matchId] ?? getMessagesForMatch(matchId);
}

// clientId makes a retry safe: the same (matchId, clientId) returns the message already stored.
export async function sendMessage(
  matchId: string,
  text: string,
  clientId: string,
): Promise<Message> {
  const { data } = await begin();
  if (Math.random() < mockFailRate) throw new ApiError("Could not send.", 503);
  const match = data.matches.find((m) => m.id === matchId);
  if (!match) throw new ApiError("This chat no longer exists.", 404);
  const thread = data.threads[matchId] ?? getMessagesForMatch(matchId);
  const id = `msg-${matchId}-${clientId}`;
  const existing = thread.find((m) => m.id === id);
  if (existing) return existing;
  const now = new Date().toISOString();
  const message: Message = {
    id,
    matchId,
    sender: "me",
    text,
    sentAt: now,
    read: false,
    status: "sent",
  };
  data.threads[matchId] = [...thread, message];
  data.matches = data.matches.map((m) =>
    m.id === matchId ? { ...m, lastMessage: text, lastMessageAt: now } : m,
  );
  return message;
}
