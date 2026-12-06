import type { Gift, MoodComment, MoodPost } from "../types";
import { getPandaById } from "./index";

const hoursAgo = (h: number) =>
  new Date(Date.now() - h * 3_600_000).toISOString();

// A creator's n-th Unsplash photo; the credit shows with it.
function photoOf(pandaId: string, n: number): MoodPost["media"] {
  const photo = getPandaById(pandaId)?.photos[n];
  if (!photo) throw new Error(`Missing photo ${n} of ${pandaId}`);
  return { kind: "photo", photo };
}

// What the server stores per post; likes and comments are counted per user by the api.
export type MoodPostSeed = Omit<
  MoodPost,
  "likedByMe" | "commentCount" | "locked"
>;

export const moodPostSeeds: MoodPostSeed[] = [
  {
    id: "mp1",
    pandaId: "p1",
    caption:
      "Tea steeping, bamboo rustling, zero plans. Come sit with me. :happy:",
    media: photoOf("p1", 0),
    postedAt: hoursAgo(3),
    likeCount: 128,
  },
  {
    id: "mp2",
    pandaId: "p4",
    caption: "Tree climbing is my cardio. Try keeping up, I dare you.",
    media: {
      kind: "video",
      video: { provider: "youtube", videoId: "J1gFk8XM4i4" },
    },
    postedAt: hoursAgo(7),
    likeCount: 342,
  },
  {
    id: "mp3",
    pandaId: "p2",
    caption: "Dumpling selfie, extra steamy. Unlock the full spread.",
    media: photoOf("p2", 1),
    postedAt: hoursAgo(11),
    likeCount: 214,
    requiredTier: "plus",
    coinPrice: 15,
  },
  {
    id: "mp4",
    pandaId: "p7",
    caption:
      "Finally alone... and yes, the whole internet is watching. Give them some privacy, will you?",
    media: {
      kind: "video",
      video: {
        provider: "facebook",
        href: "https://www.facebook.com/scmp/videos/finally-alone-giant-pandas-naturally-mate-for-the-first-time/907336576393347/",
        source: "SCMP",
      },
    },
    postedAt: hoursAgo(20),
    likeCount: 561,
  },
  {
    id: "mp5",
    pandaId: "p3",
    caption: "Peeking through the bamboo. Don't look. Okay, look a little.",
    media: photoOf("p3", 0),
    postedAt: hoursAgo(26),
    likeCount: 97,
  },
  {
    id: "mp6",
    pandaId: "p5",
    caption: "Golden hour, fluffy and fabulous. Yes, I'm glowing.",
    media: photoOf("p5", 2),
    postedAt: hoursAgo(34),
    likeCount: 289,
  },
  {
    id: "mp7",
    pandaId: "p8",
    caption:
      "Rolled down the hill again on purpose. Zero regrets, three bruises.",
    media: photoOf("p8", 0),
    postedAt: hoursAgo(49),
    likeCount: 176,
  },
  {
    id: "mp8",
    pandaId: "p6",
    caption:
      "Backstage at the bamboo grove: the footage the cameras weren't meant to catch.",
    media: {
      kind: "video",
      video: { provider: "youtube", videoId: "Gm5D9VYKQZA" },
    },
    postedAt: hoursAgo(60),
    likeCount: 478,
    requiredTier: "premium",
    coinPrice: 60,
  },
  {
    id: "mp9",
    pandaId: "p10",
    caption: "Nap face. I look like this when I think about someone. :inlove:",
    media: photoOf("p10", 1),
    postedAt: hoursAgo(75),
    likeCount: 64,
    coinPrice: 8,
  },
];

export type MoodCommentSeed = Omit<MoodComment, "likedByMe">;

type Reply = { parentId: string; replyToAuthorId: string };

const c = (
  id: string,
  postId: string,
  authorId: string,
  text: string,
  hours: number,
  likeCount: number,
  gift?: Gift,
  reply?: Reply,
): MoodCommentSeed => ({
  id,
  postId,
  authorId,
  text,
  createdAt: hoursAgo(hours),
  likeCount,
  ...(gift ? { gift } : {}),
  ...(reply ?? {}),
});

export const moodCommentSeeds: MoodCommentSeed[] = [
  c("mc1", "mp1", "p2", "Is there room on that rock for a dumpling?", 2, 12),
  c(
    "mc2",
    "mp1",
    "p3",
    "Jasmine again? You never change. Please never change.",
    2.5,
    5,
  ),
  c("mc3", "mp1", "p7", "Saving this for my next bad day.", 1, 2),
  c("mc4", "mp2", "p8", "Show-off. I fell out of that tree twice.", 6, 31),
  c(
    "mc5",
    "mp2",
    "p11",
    "The cardio is real. My legs hurt from watching.",
    5,
    9,
  ),
  c("mc6", "mp2", "p1", "Brave AND fluffy. Unfair.", 4, 14),
  c("mc7", "mp3", "p5", "Okay but I NEED the full spread.", 9, 18, {
    kind: "bamboo",
    count: 7,
  }),
  c("mc8", "mp3", "p1", "Steam goggles on. Worth it.", 8, 7),
  c(
    "mc9",
    "mp4",
    "p2",
    "Give them space! We are not a nature documentary.",
    18,
    44,
  ),
  c("mc10", "mp4", "p9", "Eyes up here, everyone. Eyes up.", 17, 26, {
    kind: "lantern",
    count: 1,
  }),
  c("mc11", "mp4", "p4", "Love is in the bamboo air.", 15, 11),
  c("mc12", "mp5", "p6", "Spotted you. Hi.", 24, 8),
  c("mc13", "mp5", "p10", "Shy is the new bold.", 23, 6),
  c("mc14", "mp6", "p3", "That glow. I'm weak.", 30, 21),
  c("mc15", "mp6", "p8", "Members only?! The drama.", 29, 4),
  c(
    "mc16",
    "mp7",
    "p4",
    "Three bruises is a personal best. Proud of you.",
    45,
    15,
  ),
  c(
    "mc17",
    "mp7",
    "p1",
    "Did you at least get the bamboo at the bottom?",
    44,
    9,
  ),
  c("mc18", "mp8", "p7", "Premium and worth every coin.", 55, 33, {
    kind: "flute",
    count: 1,
  }),
  c("mc19", "mp8", "p2", "I want to see this. Taking my coins out.", 54, 10),
  c("mc20", "mp9", "p5", "Nap face is my favourite face.", 70, 5),
  // Replies: oldest first under their parent, a creator answering a commenter among them.
  c("mcr1", "mp1", "p1", "Always room. Bring dumplings.", 1.5, 3, undefined, {
    parentId: "mc1",
    replyToAuthorId: "p2",
  }),
  c("mcr2", "mp1", "p2", "Deal. I'm bringing twelve.", 1.2, 5, undefined, {
    parentId: "mc1",
    replyToAuthorId: "p1",
  }),
  c(
    "mcr3",
    "mp2",
    "p4",
    "You fell because you looked down!",
    4.5,
    8,
    undefined,
    {
      parentId: "mc4",
      replyToAuthorId: "p8",
    },
  ),
  c("mcr4", "mp4", "p7", "Eyes up, always.", 16, 4, undefined, {
    parentId: "mc10",
    replyToAuthorId: "p9",
  }),
];
