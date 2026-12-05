# BamBoo API contract

What the app needs from the backend (Neon Postgres). The app already calls these through `expo/src/api/index.ts`, a mock with the same data; when an endpoint is live, only that file changes (it also unwraps responses like `{ match }`, maps your user id in `sender` to `"me"`, and turns `{ error }` into an `ApiError` with the HTTP status). Types are in `expo/src/types/` (`index.ts`, `api.ts`).

## Conventions

- JSON in and out. All ids are strings; all dates are ISO-8601 strings (UTC).
- Base path `/api/v1`.
- Auth: login runs on Auth0 (Universal Login, in the app). Every endpoint gets `Authorization: Bearer <Auth0 access token>`; see **Auth** below.
- Errors: non-2xx with `{ "error": "<message>" }`. The app shows `error` to the user, so write it for people ("This chat no longer exists.").
  - `400` bad input, `401` no or expired session, `403` not yours (e.g. someone else's match), `404` not found, `409` conflict (e.g. undo after messages were sent).

## Profiles: one shape for people and AI pandas

Discover, Matches and chat show real users and AI pandas the same way, as a `Panda`:

```ts
type Panda = {
  id: string;
  kind: "ai" | "user";        // "ai" = bot panda, replies come from /api/chat
  name: string;
  species: "giant" | "red";   // never shown in the app; "red" = impostor (see below)
  age: number;
  bio: string;
  photos: Photo[];            // users: 1 to 6, main first; AI pandas may have none
  interests: string[];        // ids from expo/src/interests.ts (3 to 5 per profile)
  location: string;           // "City, Country"
  coords?: { lat: number; lng: number };
  distanceKm: number;         // computed by the server (haversine) from the logged-in user's coords; if the user has none, any fallback value
  trait?: string;             // short line, e.g. "Bamboo sommelier"
  status?: { text: string; updatedAt: string };  // Notes-style, max 60 chars
  personality?: string;       // AI pandas only; never needed by the app for real users
};

type Photo =
  | { id; url; thumbUrl; alt; source?: "unsplash"; author; authorUrl; unsplashUrl }  // credit must be shown
  | { id; url; thumbUrl; alt; source: "user" };                                     // uploaded by the user
```

- **Species / impostors:** BamBoo is giant pandas only. Every real user is stored with `species: "giant"` (the server sets it; the client never sends it). `"red"` profiles are impostors seeded to showcase reporting: they claim to be giant pandas in their bio and chat, and the app never shows the species. Reporting one with the reason `"Impostor (not a giant panda)"` shows "Impostor caught!" in the app (the app knows from `species`).
- **Interests:** the app's list lives in `expo/src/interests.ts` (`id`, `label`, `icon`, `category`); the API stores and returns only ids. Validate 3 to 5 known ids per profile. The app highlights interests shared with the user, so no server logic is needed.

## Auth (Auth0)

Sign-up, log-in, log-out, password reset and email checks all happen on Auth0; the backend has no auth endpoints and stores no passwords.

- Create an **API** in the Auth0 dashboard (e.g. identifier `https://api.bamboo`); the app requests access tokens for it (`EXPO_PUBLIC_AUTH0_AUDIENCE`).
- On every request, validate the JWT: signature via the tenant's JWKS (`https://<tenant>/.well-known/jwks.json`), `iss` = `https://<tenant>/`, `aud` = the API identifier, not expired. A JWT middleware does this (e.g. `express-oauth2-jwt-bearer`, `jose`).
- The user id is the token's `sub` (e.g. `auth0|65f…`). The first request from a new `sub` creates the `users` row; read the email from the access token (add it with an Auth0 Action) or from Auth0's `/userinfo` endpoint.
- `401` when the token is missing, invalid or expired; the app then sends the user back through login.

```ts
type User = { id: string; email: string; profile: (UserProfile & { species: "giant" }) | null };  // id = Auth0 sub; profile null until setup is done
type UserProfile = { name; age; bio; photos: Photo[]; interests: string[]; location; coords?: { lat: number; lng: number } };  // no species: the server sets "giant"
```

## Me

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/me` | – | `User` (creates the user on first call, `profile: null`) · `401` without a valid token |
| PUT | `/me/profile` | `UserProfile` | `User` |
| POST | `/me/photos` | `multipart/form-data`, field `photo` (jpeg/png/webp) | `Photo` with `source: "user"` and a unique `id` |
| DELETE | `/me/photos/{photoId}` | – | `User`. Removes the photo from the saved profile and storage |
| GET | `/me/preferences` | – | `DiscoveryPreferences` |
| PUT | `/me/preferences` | `DiscoveryPreferences` | `DiscoveryPreferences` |
| GET | `/me/privacy` | – | `PrivacySettings` |
| PUT | `/me/privacy` | `PrivacySettings` | `PrivacySettings` |
| GET | `/me/notification-settings` | – | `NotificationSettings` |
| PUT | `/me/notification-settings` | `NotificationSettings` | `NotificationSettings` |
| DELETE | `/me` | – | `204`. Deletes the user's data (profile, photos, swipes, matches, messages, blocks, settings) |

- `coords` come from the device (expo-location) during profile setup; on web, or when permission is denied, the user types the city and `coords` may be missing. The server computes every `distanceKm` from the user's `coords`. **Mock only:** `expo/src/api/index.ts` scatters the mock pandas 1 to 50 km around the user (seeded by panda id) so distances look right anywhere; the real backend uses true positions. If the user edits the city text, the app drops `coords`, so send none and fall back.
```ts
type DiscoveryPreferences = { minAge: number; maxAge: number; maxDistanceKm: number | null; interests: string[] };  // null = any distance; defaults: full age range, any distance, no interests
type PrivacySettings = { showDistance: boolean; showStatus: boolean; paused: boolean };       // defaults: true, true, false
type NotificationSettings = { newMatches: boolean; messages: boolean; superLikes: boolean };  // defaults: all true
```

- **Photos:** up to 6 per profile, `photos[0]` is the main photo. Reorder (set as main) and removal both arrive as the new `photos` array in `PUT /me/profile`; on Save the app uploads new photos (`POST /me/photos`), sends `PUT /me/profile`, then calls `DELETE /me/photos/{photoId}` for removed ones (best effort). A user profile needs 1 to 6 photos: reject anything else with `400`, and never let a delete leave 0. Photo `id`s must be unique.
- **Preferences:** Discover's filter sheet and the Discovery preferences screen edit the same `DiscoveryPreferences`. Filtering still runs in the app.
- **Privacy:** apply `showDistance` and `showStatus` to what other users get from `/discover`, `/matches` and chats (omit `distanceKm`, omit `status`). `paused: true` leaves the user out of everyone's `/discover`; existing matches and chats keep working.
- **Notification settings:** the app only stores them. Use them when the backend sends pushes (not built yet).
- **Delete account:** `DELETE /me` must also delete the user in Auth0 through the Auth0 Management API (scope `delete:users`, from the backend only); the app cannot delete Auth0 users. After the call the app logs out of Auth0.
- **Not wired yet:** the app currently puts the picked image's local `uri` straight into `photos`. With the backend it will first upload to `POST /me/photos`, then send the returned `Photo` in `PUT /me/profile`. Store files in object storage (e.g. R2/S3/Vercel Blob), not in Postgres.

## Discover

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/discover` | – | `Panda[]` |
| POST | `/discover/{pandaId}/like` | `{ superLike?: boolean }` | `{ match: Match \| null }` |
| POST | `/discover/{pandaId}/pass` | – | `204` |

- `/discover` returns AI pandas and other users with a finished profile. Leave out: yourself, anyone you liked, passed, matched, unmatched, blocked, or who blocked you.
- Like on an **AI panda** → match right away. Like on a **user** → store the like; return a `Match` only when they already liked you (mutual), else `{ match: null }`.
- **Not wired yet:** pass is local in the app today; it will call `/pass` so passes survive reloads.
- Filters (age, distance, interests) run in the app for now, using the saved `/me/preferences`; query params can come later.

## Matches

```ts
type Match = {
  id: string;
  pandaId: string;          // the other side: an AI panda id or the other user's id
  matchedAt: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount: number;      // messages from the other side you haven't read
  superLike?: boolean;      // you super-liked them
};
```

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/matches` | – | `Match[]`, newest activity first |
| DELETE | `/matches/{matchId}` | – | `204`. Unmatch: both sides lose the match and chat; the pair never shows in Discover again |
| POST | `/matches/{matchId}/undo` | – | `204`. Like undone right after swiping: drop the like/match and let the profile show in Discover again. Only allowed while the chat has no messages (`409` otherwise) |

- **Not wired yet:** undo is local in the app today.

## Messages

```ts
type Message = {
  id: string;
  matchId: string;
  sender: string;   // sender's id; the app maps the logged-in user's id to "me"
  text: string;     // suggest a 1000-char cap (the app has none yet); custom emojis travel as ":name:" tokens, store as-is
  sentAt: string;
  read: boolean;
};
// The app adds a local `status` ("sending" | "sent" | "failed") to its own messages; the server doesn't store it.
```

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/matches/{matchId}/messages?since=<ISO date>` | – | `Message[]` oldest first; with `since`, only newer ones (**not wired yet:** the app loads whole threads today) |
| POST | `/matches/{matchId}/messages` | `{ text, clientId }` | `Message` |
| POST | `/matches/{matchId}/read` | – | `204`, marks the other side's messages read, resets `unreadCount` |

- `clientId`: a random id the app makes per message. Retrying a failed send reuses it, so the server must not store the same `clientId` twice in a match (return the existing message instead).
- `404` "This chat no longer exists." if the match was deleted or you're blocked.

### Live updates

Polling for now; no websocket needed for the first version.

- Open chat: the app polls `GET .../messages?since=<last sentAt>` every ~3 s.
- Matches tab: polls `GET /matches` every ~15 s for new matches, previews and unread counts.
- Later upgrade: a websocket or SSE stream pushing the same `Message` objects; the shapes stay the same.

### AI pandas

- The app keeps asking `POST /api/chat` (Expo API route in `expo/src/app/api/chat+api.ts`, key on the server) for an AI panda's reply.
- **Needed from the backend:** store AI replies like any other message (sender = the AI panda's id), so they survive reloads and devices. Cleanest: the backend calls the AI itself after saving the user's message in an AI match, then saves the reply; the app just polls. Until then, the app saves nothing for AI replies.
- Typing indicator: only shown for AI pandas while the reply is pending; no endpoint needed.

## Safety

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/blocks` | – | `{ pandaId: string; blockedAt: string }[]`, newest first |
| POST | `/blocks` | `{ pandaId }` | `204`. Deletes any match and chat with them; hides both sides from each other everywhere |
| DELETE | `/blocks/{pandaId}` | – | `204`. Unblock: they can show in Discover again; the deleted match and chat stay deleted |
| POST | `/reports` | `{ pandaId, reason }` | `204`. Saves the report, then blocks |

- `reason` is one of: `"Impostor (not a giant panda)"`, `"Fake profile"`, `"Inappropriate photos"`, `"Harassment"`, `"Spam"`, `"Other"`.
- Block, report, the blocked list and unblock all go through `src/api/`; the app keeps a cache of the blocked ids.

## Tables (suggestion)

| Table | Columns |
| --- | --- |
| `users` | `id` (= Auth0 `sub`), `email`, `created_at` |
| `profiles` | `id` (= user id, or an id for AI pandas), `kind` (`ai`/`user`), `name`, `species`, `age`, `bio`, `interests text[]`, `location`, `lat`, `lng`, `trait`, `status_text`, `status_updated_at`, `personality` |
| `photos` | `id`, `profile_id`, `url`, `thumb_url`, `alt`, `source`, `author`, `author_url`, `unsplash_url`, `position` |
| `swipes` | `from_user_id`, `to_profile_id`, `kind` (`like`/`superlike`/`pass`), `created_at`; unique pair |
| `matches` | `id`, `user_a`, `profile_b`, `super_like`, `matched_at`, `deleted_at` |
| `messages` | `id`, `match_id`, `sender_id`, `client_id`, `text`, `sent_at`, `read_at`; unique (`match_id`, `client_id`) |
| `blocks` | `blocker_id`, `blocked_id`, `created_at` |
| `reports` | `id`, `reporter_id`, `reported_id`, `reason`, `created_at` |

- AI pandas are rows in `profiles` with `kind = 'ai'` and no `users` row; seed them from `expo/src/data/`.
- `distanceKm` is computed from `lat`/`lng` of both profiles; the app sends `coords` with the profile (mock pandas have them too). Without user coords, fall back to a default.

## Not covered yet

- Moods (`expo/src/data/` `moods`) and the user's own Notes status are mock-only; endpoints can follow the same pattern when needed.
