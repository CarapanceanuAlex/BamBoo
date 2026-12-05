import type { Panda } from "./index";

// Request and response shapes of src/api/, as the backend will send them.

// What a user edits about themselves; same fields a Panda shows on a card.
export type UserProfile = Pick<
  Panda,
  "name" | "species" | "age" | "bio" | "photos" | "interests" | "location"
>;

export type User = {
  id: string;
  email: string;
  // null until the profile setup is done.
  profile: UserProfile | null;
};

export type LikeOptions = { superLike?: boolean };
