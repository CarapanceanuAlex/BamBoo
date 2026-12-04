import type { Match, Message, Mood, Panda, Photo } from "../types";
import photoData from "./photos.json";

// Written by `bun run photos`.
// Partial: a panda added without re-running the script gets no photos instead of undefined.
const photos: Partial<Record<string, Photo[]>> = photoData;

export const pandas = [
  {
    id: "p1",
    name: "Mei",
    species: "giant",
    age: 24,
    bio: "Sunrise bamboo walks and strong jasmine tea.",
    photos: photos.p1 ?? [],
    interests: ["tea", "hiking", "calligraphy"],
    location: "Chengdu",
    distanceKm: 3,
    trait: "Tea sommelier",
    status: {
      text: "steeping something strong today",
      updatedAt: "2026-12-03T16:00:00Z",
    },
    personality:
      "Warm and a little teasing, obsessed with tea. Drops tea metaphors and gently pokes fun at the other person.",
  },
  {
    id: "p2",
    name: "Bao",
    species: "giant",
    age: 27,
    bio: "Professional napper, amateur chef. Dumplings are a love language.",
    photos: photos.p2 ?? [],
    interests: ["cooking", "naps", "board games"],
    location: "Chengdu",
    distanceKm: 7,
    trait: "Dumpling enthusiast",
    status: {
      text: "dumpling o'clock :drool:",
      updatedAt: "2026-12-04T07:00:00Z",
    },
    personality:
      "Goofy foodie who turns everything into a food pun. Easily distracted by dinner plans and dumplings.",
  },
  {
    id: "p9",
    name: "Momo",
    species: "red",
    age: 22,
    bio: "Zero chill, infinite snacks. I will talk your ear off about everything.",
    photos: photos.p9 ?? [],
    interests: ["gossip", "fruit", "dancing"],
    location: "Wolong",
    distanceKm: 18,
    trait: "Chatterbox",
    status: {
      text: "no thoughts, just vibes :happy:",
      updatedAt: "2026-12-03T22:00:00Z",
    },
    personality:
      "Hyper and chatty, jumps between topics mid-sentence. Fast, excited replies with lots of exclamation marks and tiny tangents.",
  },
  {
    id: "p3",
    name: "Lin",
    species: "giant",
    age: 25,
    bio: "I sketch bamboo in ink and talk to it a little.",
    photos: photos.p3 ?? [],
    interests: ["sumi-e", "poetry", "gardening"],
    location: "Ya'an",
    distanceKm: 12,
    trait: "Ink artist",
    status: { text: "ink on my paws again", updatedAt: "2026-12-04T04:00:00Z" },
    personality:
      "Dreamy and poetic. Speaks in short lyrical lines about ink, mist and bamboo.",
  },
  {
    id: "p4",
    name: "Tao",
    species: "giant",
    age: 29,
    bio: "Climbing trees is cardio. Looking for a partner for the canopy.",
    photos: photos.p4 ?? [],
    interests: ["climbing", "running", "photography"],
    location: "Ya'an",
    distanceKm: 15,
    trait: "Canopy climber",
    status: {
      text: "top of the tallest tree today",
      updatedAt: "2026-12-03T10:00:00Z",
    },
    personality:
      "Energetic and sporty, always up for an adventure. Uses lots of exclamation marks and canopy-climbing talk!",
  },
  {
    id: "p10",
    name: "Kiko",
    species: "red",
    age: 26,
    bio: "Curled up in a tree with my tail as a blanket. Wake me for dinner.",
    photos: photos.p10 ?? [],
    interests: ["napping", "tea", "knitting"],
    location: "Kunming",
    distanceKm: 35,
    trait: "Tail-wrapper",
    personality:
      "Sleepy and cozy, yawns a lot and talks slowly. Keeps drifting toward naps, warm blankets and fluffy tails.",
  },
  {
    id: "p5",
    name: "Xiao",
    species: "giant",
    age: 23,
    bio: "Night owl. Lantern festivals and quiet rooftops.",
    photos: photos.p5 ?? [],
    interests: ["lanterns", "music", "stargazing"],
    location: "Chengdu",
    distanceKm: 5,
    trait: "Lantern keeper",
    status: {
      text: "lantern night soon :inlove:",
      updatedAt: "2026-12-04T09:00:00Z",
    },
    personality:
      "Shy night owl who types in soft lowercase with no shouting. Warms up slowly and likes quiet rooftop talk.",
  },
  {
    id: "p6",
    name: "Hua",
    species: "giant",
    age: 26,
    bio: "Bookshop cat person, but pandas will do.",
    photos: photos.p6 ?? [],
    interests: ["books", "cats", "coffee"],
    location: "Mianyang",
    distanceKm: 40,
    trait: "Bookworm",
    status: {
      text: "one more chapter... :bleh:",
      updatedAt: "2026-12-04T01:00:00Z",
    },
    personality:
      "Witty and bookish, fond of literary references and dry humour. Quotes or alludes to books now and then.",
  },
  {
    id: "p11",
    name: "Rui",
    species: "red",
    age: 28,
    bio: "Moved your keys? Wasn't me. Probably. Catch me in the treetops.",
    photos: photos.p11 ?? [],
    interests: ["pranks", "climbing", "puzzles"],
    location: "Ilam, Nepal",
    distanceKm: 60,
    trait: "Treetop trickster",
    personality:
      "Sly prankster with a straight face. Teases, sets up small jokes and fibs playfully, then admits it with a wink.",
  },
  {
    id: "p7",
    name: "Jun",
    species: "giant",
    age: 30,
    bio: "Slow mornings, slower evenings. Fluent in snacks.",
    photos: photos.p7 ?? [],
    interests: ["snacks", "yoga", "travel"],
    location: "Chengdu",
    distanceKm: 9,
    trait: "Calm presence",
    status: {
      text: "quiet morning, warm tea",
      updatedAt: "2026-12-04T11:00:00Z",
    },
    personality:
      "Laid-back and slow-talking, never in a hurry. Keeps steering the chat toward snacks and lazy afternoons.",
  },
  {
    id: "p8",
    name: "Yue",
    species: "giant",
    age: 28,
    bio: "Moon watcher and amateur drummer.",
    photos: photos.p8 ?? [],
    interests: ["drums", "astronomy", "baking"],
    location: "Leshan",
    distanceKm: 55,
    trait: "Moon watcher",
    status: {
      text: "the moon is out early tonight",
      updatedAt: "2026-12-03T19:00:00Z",
    },
    personality:
      "Playful and rhythmic, full of moon and drumbeat metaphors. Teases lightly and loves a good tempo.",
  },
] satisfies Panda[];

export const initialMatches = [
  {
    id: "m1",
    pandaId: "p1",
    matchedAt: "2026-11-28T18:20:00Z",
    lastMessage: "Either way I am in :inlove:",
    lastMessageAt: "2026-11-30T09:18:00Z",
    unreadCount: 2,
  },
  {
    id: "m2",
    pandaId: "p3",
    matchedAt: "2026-11-29T12:05:00Z",
    lastMessage: "Send me a sketch!",
    lastMessageAt: "2026-11-30T20:42:00Z",
    unreadCount: 0,
  },
  {
    id: "m3",
    pandaId: "p5",
    matchedAt: "2026-12-01T21:30:00Z",
    lastMessage: "See you at the festival.",
    lastMessageAt: "2026-12-01T22:10:00Z",
    unreadCount: 2,
  },
  {
    id: "m4",
    pandaId: "p7",
    matchedAt: "2026-12-02T07:45:00Z",
    unreadCount: 0,
  },
] satisfies Match[];

const messages = [
  {
    id: "msg1",
    matchId: "m1",
    sender: "p1",
    text: "Hi! Your bio made me laugh.",
    sentAt: "2026-11-28T18:30:00Z",
    read: true,
  },
  {
    id: "msg2",
    matchId: "m1",
    sender: "me",
    text: "Thanks! Tea walk this weekend?",
    sentAt: "2026-11-28T18:45:00Z",
    read: true,
  },
  {
    id: "msg3",
    matchId: "m1",
    sender: "p1",
    text: "Jasmine or oolong?",
    sentAt: "2026-11-30T09:15:00Z",
    read: false,
  },
  {
    id: "msg10",
    matchId: "m1",
    sender: "p1",
    text: "Either way I am in :inlove:",
    sentAt: "2026-11-30T09:18:00Z",
    read: false,
  },
  {
    id: "msg4",
    matchId: "m2",
    sender: "me",
    text: "Love your ink work.",
    sentAt: "2026-11-29T12:30:00Z",
    read: true,
  },
  {
    id: "msg5",
    matchId: "m2",
    sender: "p3",
    text: "Thank you! Bamboo is my favourite subject.",
    sentAt: "2026-11-30T20:30:00Z",
    read: true,
  },
  {
    id: "msg6",
    matchId: "m2",
    sender: "me",
    text: "Send me a sketch!",
    sentAt: "2026-11-30T20:42:00Z",
    read: true,
  },
  {
    id: "msg7",
    matchId: "m3",
    sender: "me",
    text: "Are you going to the lantern festival?",
    sentAt: "2026-12-01T21:45:00Z",
    read: true,
  },
  {
    id: "msg8",
    matchId: "m3",
    sender: "p5",
    text: "Of course! I help hang them.",
    sentAt: "2026-12-01T22:05:00Z",
    read: false,
  },
  {
    id: "msg9",
    matchId: "m3",
    sender: "p5",
    text: "See you at the festival.",
    sentAt: "2026-12-01T22:10:00Z",
    read: false,
  },
] satisfies Message[];

export const moods = [
  {
    id: "cozy",
    name: "Cozy",
    glyph: "春",
    description: "Tea, blankets and slow evenings.",
    pandaIds: ["p1", "p2", "p10", "p7"],
  },
  {
    id: "adventurous",
    name: "Adventurous",
    glyph: "竹",
    description: "Trees to climb and trails to find.",
    pandaIds: ["p4", "p11", "p8"],
  },
  {
    id: "creative",
    name: "Creative",
    glyph: "福",
    description: "Ink, music and quiet ideas.",
    pandaIds: ["p3", "p5", "p9", "p6"],
  },
] satisfies Mood[];

export function getPandaById(id: string): Panda | undefined {
  return pandas.find((p) => p.id === id);
}

export function getMessagesForMatch(matchId: string): Message[] {
  return messages.filter((m) => m.matchId === matchId);
}
