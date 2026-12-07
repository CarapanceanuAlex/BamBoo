import { messagePreview } from "./chatPhotos";
import { spokenText } from "./emojis";
import { isFluteActive } from "./shop";
import { tierHasPerk } from "./tiers";
import type {
  AppNotification,
  NotificationSettings,
  Panda,
  TierId,
} from "./types";

// Free plan sees who liked you only while a flute is active.
export const canSeeWhoLiked = (
  tier: TierId,
  likesUnlockedUntil: string | null | undefined,
  now: Date,
) => tierHasPerk(tier, "whoLikedYou") || isFluteActive(likesUnlockedUntil, now);

// What a message notification shows: the chat list's preview, with custom emoji read out.
export function previewOf(
  text: string,
  photoCount: number,
  gift?: Parameters<typeof messagePreview>[2],
  gif?: Parameters<typeof messagePreview>[3],
): string {
  return spokenText(messagePreview(text, photoCount, gift, gif));
}

// Short and playful, like a game's notifications.
export function notificationText(
  n: AppNotification,
  panda: Pick<Panda, "name"> | undefined,
  canSeeWho: boolean,
): { title: string; body: string } {
  const name = panda?.name ?? "A panda";
  switch (n.kind) {
    case "match":
      return {
        title: "It's a match! 🐼",
        body: `${name} likes you too. Say hi before the bamboo runs out!`,
      };
    case "message":
      return { title: name, body: n.preview ?? "Sent you a message." };
    case "earnings":
      return {
        title: `+${n.coins ?? 0} coins! 🪙`,
        body:
          (n.count ?? 1) > 1
            ? `${n.count} pandas unlocked your posts.`
            : `${name} unlocked your post.`,
      };
    case "superLike":
      return canSeeWho
        ? {
            title: `${name} super-liked you ⭐`,
            body: "Swipe now, they're waiting!",
          }
        : {
            title: "Someone super-liked you ⭐",
            body: "Swipe now, they're waiting!",
          };
  }
}

// Where a tap on the notification goes.
export function notificationUrl(n: AppNotification, canSeeWho: boolean) {
  switch (n.kind) {
    case "match":
    case "message":
      return `/chat/${n.matchId ?? ""}` as const;
    case "earnings":
      return "/earnings" as const;
    case "superLike":
      return canSeeWho
        ? ("/likes" as const)
        : ("/paywall?perk=whoLikedYou" as const);
  }
}

const settingKey = {
  match: "newMatches",
  message: "messages",
  superLike: "superLikes",
  earnings: "earnings",
} as const satisfies Record<
  AppNotification["kind"],
  keyof NotificationSettings
>;

// The user's toggles decide; a message for the chat on screen, or from a blocked panda, never notifies.
export function shouldNotify(
  n: AppNotification,
  settings: NotificationSettings,
  openChatId: string | null,
  blockedPandaIds: ReadonlySet<string> = new Set(),
): boolean {
  if (!settings[settingKey[n.kind]]) return false;
  if (n.pandaId && blockedPandaIds.has(n.pandaId)) return false;
  if (n.kind === "message" && n.matchId && n.matchId === openChatId) {
    return false;
  }
  return true;
}

// Several earnings arriving together become one: coins and unlocks add up, and the last one's id stands for the group.
export function groupEarnings(events: AppNotification[]): AppNotification[] {
  const earnings = events.filter((e) => e.kind === "earnings");
  if (earnings.length < 2) return events;
  const last = earnings[earnings.length - 1];
  const grouped: AppNotification = {
    id: last.id,
    kind: "earnings",
    createdAt: last.createdAt,
    coins: earnings.reduce((sum, e) => sum + (e.coins ?? 0), 0),
    count: earnings.reduce((sum, e) => sum + (e.count ?? 1), 0),
  };
  return [...events.filter((e) => e.kind !== "earnings"), grouped];
}
