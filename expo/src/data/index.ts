import type { Match, Message, Mood, Panda } from "../types";

// Photos are left empty: no new image files were added yet.
const pandas = [
  {
    id: "p1",
    name: "Mei",
    age: 24,
    bio: "Sunrise bamboo walks and strong jasmine tea.",
    photos: [],
    interests: ["tea", "hiking", "calligraphy"],
    location: "Chengdu",
    distanceKm: 3,
    trait: "Tea sommelier",
  },
  {
    id: "p2",
    name: "Bao",
    age: 27,
    bio: "Professional napper, amateur chef. Dumplings are a love language.",
    photos: [],
    interests: ["cooking", "naps", "board games"],
    location: "Chengdu",
    distanceKm: 7,
    trait: "Dumpling enthusiast",
  },
  {
    id: "p3",
    name: "Lin",
    age: 25,
    bio: "I sketch bamboo in ink and talk to it a little.",
    photos: [],
    interests: ["sumi-e", "poetry", "gardening"],
    location: "Ya'an",
    distanceKm: 12,
    trait: "Ink artist",
  },
  {
    id: "p4",
    name: "Tao",
    age: 29,
    bio: "Climbing trees is cardio. Looking for a partner for the canopy.",
    photos: [],
    interests: ["climbing", "running", "photography"],
    location: "Ya'an",
    distanceKm: 15,
    trait: "Canopy climber",
  },
  {
    id: "p5",
    name: "Xiao",
    age: 23,
    bio: "Night owl. Lantern festivals and quiet rooftops.",
    photos: [],
    interests: ["lanterns", "music", "stargazing"],
    location: "Chengdu",
    distanceKm: 5,
    trait: "Lantern keeper",
  },
  {
    id: "p6",
    name: "Hua",
    age: 26,
    bio: "Bookshop cat person, but pandas will do.",
    photos: [],
    interests: ["books", "cats", "coffee"],
    location: "Mianyang",
    distanceKm: 40,
    trait: "Bookworm",
  },
  {
    id: "p7",
    name: "Jun",
    age: 30,
    bio: "Slow mornings, slower evenings. Fluent in snacks.",
    photos: [],
    interests: ["snacks", "yoga", "travel"],
    location: "Chengdu",
    distanceKm: 9,
    trait: "Calm presence",
  },
  {
    id: "p8",
    name: "Yue",
    age: 28,
    bio: "Moon watcher and amateur drummer.",
    photos: [],
    interests: ["drums", "astronomy", "baking"],
    location: "Leshan",
    distanceKm: 55,
    trait: "Moon watcher",
  },
] satisfies Panda[];

export const matches = [
  {
    id: "m1",
    pandaId: "p1",
    matchedAt: "2026-11-28T18:20:00Z",
    lastMessage: "Either way I am in :smiley:",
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
    text: "Either way I am in :smiley:",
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
    pandaIds: ["p1", "p2", "p7"],
  },
  {
    id: "adventurous",
    name: "Adventurous",
    glyph: "竹",
    description: "Trees to climb and trails to find.",
    pandaIds: ["p4", "p8"],
  },
  {
    id: "creative",
    name: "Creative",
    glyph: "福",
    description: "Ink, music and quiet ideas.",
    pandaIds: ["p3", "p5", "p6"],
  },
] satisfies Mood[];

export function getPandaById(id: string): Panda | undefined {
  return pandas.find((p) => p.id === id);
}

export function getMatchById(id: string): Match | undefined {
  return matches.find((m) => m.id === id);
}

export function getMessagesForMatch(matchId: string): Message[] {
  return messages.filter((m) => m.matchId === matchId);
}
