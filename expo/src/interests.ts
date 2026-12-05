import type { MaterialCommunityIcons } from "@expo/vector-icons";

export type InterestCategory =
  "Food" | "Outdoors" | "Chill" | "Social" | "Creative" | "Sport";

export type Interest = {
  id: string;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  category: InterestCategory;
};

// The one list of interests; Panda.interests, profiles and filters store ids from here.
export const interests: Interest[] = [
  { id: "tea", label: "Tea", icon: "tea", category: "Food" },
  { id: "cooking", label: "Cooking", icon: "chef-hat", category: "Food" },
  { id: "baking", label: "Baking", icon: "cupcake", category: "Food" },
  { id: "snacks", label: "Snacks", icon: "cookie", category: "Food" },
  { id: "fruit", label: "Fruit", icon: "fruit-cherries", category: "Food" },
  { id: "coffee", label: "Coffee", icon: "coffee", category: "Food" },
  {
    id: "dumplings",
    label: "Dumplings",
    icon: "food-takeout-box",
    category: "Food",
  },
  { id: "hiking", label: "Hiking", icon: "hiking", category: "Outdoors" },
  {
    id: "climbing",
    label: "Tree climbing",
    icon: "tree",
    category: "Outdoors",
  },
  { id: "gardening", label: "Gardening", icon: "flower", category: "Outdoors" },
  {
    id: "stargazing",
    label: "Stargazing",
    icon: "telescope",
    category: "Outdoors",
  },
  { id: "travel", label: "Travel", icon: "airplane", category: "Outdoors" },
  { id: "camping", label: "Camping", icon: "tent", category: "Outdoors" },
  {
    id: "photography",
    label: "Photography",
    icon: "camera",
    category: "Outdoors",
  },
  { id: "naps", label: "Naps", icon: "sleep", category: "Chill" },
  { id: "books", label: "Books", icon: "book-open-variant", category: "Chill" },
  { id: "yoga", label: "Yoga", icon: "meditation", category: "Chill" },
  { id: "cats", label: "Cats", icon: "cat", category: "Chill" },
  { id: "puzzles", label: "Puzzles", icon: "puzzle", category: "Chill" },
  {
    id: "board-games",
    label: "Board games",
    icon: "dice-multiple",
    category: "Chill",
  },
  {
    id: "knitting",
    label: "Knitting",
    icon: "scissors-cutting",
    category: "Chill",
  },
  { id: "gossip", label: "Gossip", icon: "message-text", category: "Social" },
  {
    id: "dancing",
    label: "Dancing",
    icon: "human-female-dance",
    category: "Social",
  },
  {
    id: "karaoke",
    label: "Karaoke",
    icon: "microphone-variant",
    category: "Social",
  },
  { id: "pranks", label: "Pranks", icon: "emoticon-wink", category: "Social" },
  {
    id: "festivals",
    label: "Lantern festivals",
    icon: "party-popper",
    category: "Social",
  },
  {
    id: "volunteering",
    label: "Volunteering",
    icon: "hand-heart",
    category: "Social",
  },
  {
    id: "languages",
    label: "Languages",
    icon: "translate",
    category: "Social",
  },
  {
    id: "calligraphy",
    label: "Calligraphy",
    icon: "fountain-pen-tip",
    category: "Creative",
  },
  { id: "sumi-e", label: "Sumi-e ink", icon: "brush", category: "Creative" },
  { id: "poetry", label: "Poetry", icon: "feather", category: "Creative" },
  { id: "music", label: "Music", icon: "music", category: "Creative" },
  {
    id: "drums",
    label: "Drums",
    icon: "music-clef-treble",
    category: "Creative",
  },
  { id: "pottery", label: "Pottery", icon: "pot-mix", category: "Creative" },
  {
    id: "theatre",
    label: "Theatre",
    icon: "drama-masks",
    category: "Creative",
  },
  { id: "running", label: "Running", icon: "run", category: "Sport" },
  { id: "swimming", label: "Swimming", icon: "swim", category: "Sport" },
  { id: "cycling", label: "Cycling", icon: "bike", category: "Sport" },
  { id: "tai-chi", label: "Tai chi", icon: "karate", category: "Sport" },
  { id: "badminton", label: "Badminton", icon: "badminton", category: "Sport" },
  { id: "gym", label: "Gym", icon: "dumbbell", category: "Sport" },
];

export const interestCategories: InterestCategory[] = [
  "Food",
  "Outdoors",
  "Chill",
  "Social",
  "Creative",
  "Sport",
];

export const MIN_INTERESTS = 3;
export const MAX_INTERESTS = 5;

const byId = new Map(interests.map((i) => [i.id, i]));

// Unknown ids (stale data) are skipped rather than shown raw.
export function getInterests(ids: string[]): Interest[] {
  return ids.flatMap((id) => byId.get(id) ?? []);
}

// Interests both sides picked come first; the sort is stable, so the rest keep their order.
export function sharedFirst(ids: string[], mine: string[]): string[] {
  return [...ids].sort(
    (a, b) => Number(mine.includes(b)) - Number(mine.includes(a)),
  );
}

export const interestLabels = (ids: string[]): string[] =>
  getInterests(ids).map((i) => i.label);
