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
