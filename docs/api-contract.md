# BamBoo API contract

What the app needs from the backend (Neon Postgres). The app already calls these through `expo/src/api/index.ts`, a mock with the same data; when an endpoint is live, only that file changes (it also unwraps responses like `{ match }`, maps your user id in `sender` to `"me"`, and turns `{ error }` into an `ApiError` with the HTTP status). Types are in `expo/src/types/` (`index.ts`, `api.ts`).

## Conventions

- JSON in and out. All ids are strings; all dates are ISO-8601 strings (UTC).
- Base path `/api/v1`.
- Auth: login runs on Auth0 (Universal Login, in the app). Every endpoint gets `Authorization: Bearer <Auth0 access token>`; see **Auth** below.
- Errors: non-2xx with `{ "error": "<message>" }`. The app shows `error` to the user, so write it for people ("This chat no longer exists.").
  - `400` bad input, `401` no or expired session, `403` not yours (e.g. someone else's match), `404` not found, `409` conflict (e.g. undo after messages were sent), `429` a plan limit was reached.
  - Plan errors also carry `{ "error", "code": "limit_reached" | "upgrade_required", "perk": "likes" | "superLikes" | "undos" | "boost" … }`: `429 limit_reached` (daily counter used up, boost cooling down) or `403 upgrade_required` (perk not in the plan). The app opens the paywall on that `perk`.

## Profiles: one shape for people and AI pandas

Discover, Matches and chat show real users and AI pandas the same way, as a `Panda`:

```ts
type Panda = {
  id: string;
  kind: "ai" | "user"; // "ai" = bot panda, replies come from POST /matches/{id}/reply (mock: /api/chat)
  name: string;
  species: "giant" | "red"; // never shown in the app; "red" = impostor (see below)
  age: number;
  bio: string;
  photos: Photo[]; // users: 1 to 6, main first; AI pandas may have none
  interests: string[]; // ids from expo/src/interests.ts (3 to 5 per profile)
  location: string; // "City, Country"
  coords?: { lat: number; lng: number };
  distanceKm?: number; // absent when the panda hides its distance (privacy `showDistance`, coords left out too); computed by the server (haversine) from the logged-in user's coords; if the user has none, any fallback value
  trait?: string; // short line, e.g. "Bamboo sommelier"
  status?: { text: string; updatedAt: string }; // Notes-style, max 60 chars
  personality?: string; // AI pandas only; never needed by the app for real users
  tier?: "free" | "plus" | "premium"; // paid members get a badge; absent = free
};

type Photo =
  | {
      id;
      url;
      thumbUrl;
      alt;
      source?: "unsplash";
      author;
      authorUrl;
      unsplashUrl;
    } // credit must be shown
  | { id; url; thumbUrl; alt; source: "user" }; // uploaded by the user
```

- **Species / impostors:** BamBoo is giant pandas only. Every real user is stored with `species: "giant"` (the server sets it; the client never sends it). `"red"` profiles are impostors seeded to showcase reporting: they claim to be giant pandas in their bio and chat, and the app never shows the species. Reporting one with the reason `"Impostor (not a giant panda)"` shows "Impostor caught!" in the app (the app knows from `species`).
- **Interests:** the app's list lives in `expo/src/interests.ts` (`id`, `label`, `icon`, `category`); the API stores and returns only ids. Validate 3 to 5 known ids per profile. The app highlights interests shared with the user, so no server logic is needed.

## Auth (Auth0)

Sign-up, log-in, log-out, password reset and email checks all happen on Auth0; the backend has no auth endpoints and stores no passwords. The app asks Auth0 to email the password reset link itself (public `change_password` call); only the email change goes through the backend (`PUT /me/email`), which must also update the Auth0 user, since the reset link goes to the address Auth0 has.

- Create an **API** in the Auth0 dashboard (e.g. identifier `https://api.bamboo`); the app requests access tokens for it (`EXPO_PUBLIC_AUTH0_AUDIENCE`).
- Configure the API to sign access tokens with RS256. Set the same identifier as `EXPO_PUBLIC_AUTH0_AUDIENCE` in the Expo app's ignored `.env.local` and as the backend's `AUTH0_AUDIENCE`; keep the tenant domain in backend config as `AUTH0_DOMAIN`.
- On every request, validate the JWT: signature via the tenant's JWKS (`https://<tenant>/.well-known/jwks.json`), `iss` = `https://<tenant>/`, `aud` = the API identifier, not expired. A JWT middleware does this (e.g. `express-oauth2-jwt-bearer`, `jose`).
- The user id is the token's `sub` (e.g. `auth0|65f…`). The first request from a new `sub` creates the `users` row; read the email from the access token (add it with an Auth0 Action) or from Auth0's `/userinfo` endpoint.
- `401` when the token is missing, invalid or expired; the app then sends the user back through login.
- When `EXPO_PUBLIC_API_URL` is set, the Expo session sends an Auth0 access token as a Bearer token to `GET /api/v1/me`; other API calls still use the mock. Never put an Auth0 client secret or Management API token in the app.

```ts
type User = {
  id: string;
  email: string;
  profile: (UserProfile & { species: "giant" }) | null;
}; // id = Auth0 sub; profile null until setup is done
type UserProfile = {
  name;
  age;
  bio;
  photos: Photo[];
  interests: string[];
  location;
  coords?: { lat: number; lng: number };
}; // no species: the server sets "giant"
```

## Me

| Method | Path                        | Body                                                                       | Returns                                                                                                                                                                                    |
| ------ | --------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/me`                       | –                                                                          | `User` (creates the user on first call, `profile: null`) · `401` without a valid token                                                                                                     |
| PUT    | `/me/email`                 | `{ email }`                                                                | `User`. `400` for a malformed email. The backend must change it in Auth0 through the Management API (`update:users`) and have Auth0 re-verify it; the app never changes it in Auth0 itself |
| PUT    | `/me/profile`               | `UserProfile`; photos must be returned by this user's `/me/photos` uploads | `User`; replaces profile and photo order in one database transaction                                                                                                                       |
| POST   | `/me/photos`                | `multipart/form-data`, field `photo` (jpeg/png/webp), max 10 MB            | `Photo` with `source: "user"` and a unique `id`; private object storage, signed read URL expires after 1 hour                                                                              |
| DELETE | `/me/photos/{photoId}`      | –                                                                          | `User`. Removes a saved photo (while at least one remains) or cleans up an uploaded photo not yet saved                                                                                    |
| GET    | `/me/preferences`           | –                                                                          | `DiscoveryPreferences`                                                                                                                                                                     |
| PUT    | `/me/preferences`           | `DiscoveryPreferences`                                                     | `DiscoveryPreferences`                                                                                                                                                                     |
| GET    | `/me/privacy`               | –                                                                          | `PrivacySettings`                                                                                                                                                                          |
| PUT    | `/me/privacy`               | `PrivacySettings`                                                          | `PrivacySettings`                                                                                                                                                                          |
| GET    | `/me/status`                | –                                                                          | `{ status: { text, updatedAt } \| null }`                                                                                                                                                  |
| PUT    | `/me/status`                | `{ text }` (trimmed, max 60 characters, one line; empty clears)            | `{ status: { text, updatedAt } \| null }`                                                                                                                                                  |
| GET    | `/me/notification-settings` | –                                                                          | `NotificationSettings`                                                                                                                                                                     |
| PUT    | `/me/notification-settings` | `NotificationSettings`                                                     | `NotificationSettings`                                                                                                                                                                     |
| GET    | `/me/notifications`         | query `after=<id>` (optional)                                              | `AppNotification[]`, oldest first, only events after `after`. See "Notifications" below                                                                                                    |
| POST   | `/me/push-tokens`           | `{ token, platform: "ios" \| "android" }`                                  | `204`. Stores this phone's Expo push token; a token moves to whoever signed in on the device last                                                                                          |
| DELETE | `/me`                       | –                                                                          | `204`. Deletes the user's data (profile, photos, swipes, matches, messages, blocks, settings)                                                                                              |

Profile photos are stored in the private `profile-photos` bucket. Postgres stores the object key, never the temporary signed URL; `GET /me` creates fresh one-hour URLs. Updating a profile removes old photo objects only after the new profile transaction commits.

- `coords` come from the device (expo-location) during profile setup; on web, or when permission is denied, the user types the city and `coords` may be missing. The server computes every `distanceKm` from the user's `coords`. **Mock only:** `expo/src/api/index.ts` scatters the mock pandas 1 to 50 km around the user (seeded by panda id) so distances look right anywhere; the real backend uses true positions. If the user edits the city text, the app drops `coords`, so send none and fall back.

```ts
type DiscoveryPreferences = {
  minAge: number;
  maxAge: number;
  maxDistanceKm: number | null;
  interests: string[];
}; // null = any distance; defaults: full age range, any distance, no interests
type PrivacySettings = {
  showDistance: boolean;
  showStatus: boolean;
  paused: boolean;
}; // defaults: true, true, false
type NotificationSettings = {
  newMatches: boolean;
  messages: boolean;
  superLikes: boolean;
  earnings: boolean;
}; // defaults: all true
type AppNotification = {
  id: string; // increasing, so `after=<id>` pages
  kind: "match" | "message" | "earnings" | "superLike";
  createdAt: string;
  pandaId?: string;
  matchId?: string; // match, message
  postId?: string; // earnings
  coins?: number; // earnings: my share
  count?: number; // earnings: unlocks the event stands for
  preview?: string; // message
};
```

- **Photos:** up to 6 per profile, `photos[0]` is the main photo. Reorder (set as main) and removal both arrive as the new `photos` array in `PUT /me/profile`; on Save the app uploads new photos (`POST /me/photos`), sends `PUT /me/profile`, then calls `DELETE /me/photos/{photoId}` for removed ones (best effort). A user profile needs 1 to 6 photos: reject anything else with `400`, and never let a delete leave 0. Photo `id`s must be unique.
- **Preferences:** Discover's filter sheet and the Discovery preferences screen edit the same `DiscoveryPreferences`. Filtering still runs in the app.
- **Privacy:** apply `showDistance` and `showStatus` to what other users get from `/discover`, `/matches` and chats (omit `distanceKm`, omit `status`). `paused: true` leaves the user out of everyone's `/discover`; existing matches and chats keep working.
- **Notification settings:** one flag per kind (`newMatches` = `match`, `messages` = `message`, `superLikes` = `superLike`, `earnings` = `earnings`). The app applies them to its banners and system notifications; the server must apply them to pushes too.
- **Notifications:** the app polls `GET /me/notifications?after=<id>` every 15 seconds while open and keeps the last id. Events, oldest first: `match` (a mutual like; `pandaId`, `matchId`), `superLike` (a panda super-liked me; `pandaId`, and the app hides the name on plans that cannot see who liked), `earnings` (one per credited coin unlock of my post; `postId`, `pandaId`, `coins` = my share). New chat messages are not in this feed: the app sees them in the chats. The first read after opening the app sets the cursor only. Ids are numeric strings; without `after` the backend returns the newest 100 (oldest first), with `after` the next 100 after it. Events from a blocked (or blocking) panda are left out, and a `superLike` has no `pandaId` while the plan cannot see who liked (no Bamboo+/Premium, no flute). Undoing the like that caused a `match` or `superLike` removes that event. The mock also simulates a super-like 2 minutes after the data began, a match at 3 minutes, then one every 5 minutes alternately (3 of each at most); the backend sends real events instead.
- **Push:** `POST /me/push-tokens { token, platform }` stores an Expo push token. The server then sends Expo push for these four events, honouring the user's notification settings, with `data: { url }` (`/chat/<matchId>`, `/earnings`, `/likes`, or `/paywall?perk=whoLikedYou` for a super-like the plan cannot see); texts match `expo/src/notifications.ts`. Done for all four. The mock (no backend) schedules local notifications for its predictable events instead.
- **Delete account:** `DELETE /me` must also delete the user in Auth0 through the Auth0 Management API (scope `delete:users`, from the backend only); the app cannot delete Auth0 users. After the call the app logs out of Auth0.
- **Not wired yet:** the app currently puts the picked image's local `uri` straight into `photos`. With the backend it will first upload to `POST /me/photos`, then send the returned `Photo` in `PUT /me/profile`. Store files in object storage (e.g. R2/S3/Vercel Blob), not in Postgres.

## Subscription (tiers, Mollie test checkout)

Free, Bamboo+ (`plus`, €4.99/month) and Bamboo Premium (`premium`, €14.99/month). Prices are in EUR (chosen for the Mollie test setup). **Test mode only: the first month is paid on Mollie's hosted test checkout, no real money.** The limits table is in `expo/src/tiers.ts`; the server must enforce the same numbers (the app also checks them, only to avoid a pointless swipe).

|                             | Free                     | Bamboo+   | Premium   |
| --------------------------- | ------------------------ | --------- | --------- |
| Likes per day               | 50                       | unlimited | unlimited |
| Super-likes per day         | 1                        | 5         | unlimited |
| Undos per day               | 1                        | unlimited | unlimited |
| See who liked you           | count and blurred photos | yes       | yes       |
| Impostor radar              | –                        | –         | yes       |
| Boost (30 min, once a week) | –                        | –         | yes       |
| Gold seal on your card      | –                        | –         | yes       |
| Ads                         | shown                    | hidden    | hidden    |

```ts
type TierId = "free" | "plus" | "premium";
type Subscription = {
  tier: TierId;
  renewsAt: string | null; // demo: one month after the last change; null on Free
  usage: { likes: number; superLikes: number; undos: number; resetsAt: string }; // counters reset at the user's local midnight (see below)
  boost: { availableAt: string; activeUntil: string | null }; // availableAt in the past = ready; the next boost opens a week after the last start
};
type LikesReceived = { count: number; pandas: Panda[] }; // pandas = [] without "See who liked you"
```

| Method | Path                       | Body       | Returns                                                                                                                                                                                             |
| ------ | -------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/me/subscription`         | –          | `Subscription` (counters already rolled over if the day changed)                                                                                                                                    |
| PUT    | `/me/subscription`         | `{ tier }` | `Subscription`. Mock only: the app calls it after a paid test payment (or for Cancel, back to Free). The real backend must not offer it; it upgrades by itself once Mollie says `paid`              |
| POST   | `/me/boost`                | –          | `Subscription`. `403 upgrade_required` below Premium, `429 limit_reached` while running or cooling down. While `activeUntil` is in the future, show the user's profile first in others' `/discover` |
| GET    | `/me/likes-received`       | –          | `LikesReceived`: users who liked the user and are not matched yet (nor blocked, nor swiped by the user), newest first. On Free send only `count`                                                    |
| POST   | `/discover/{pandaId}/undo` | –          | `204`. Takes back the last like or pass (drops the match too); counts against the daily undo limit (`429 limit_reached`, perk `undos`) and refunds the like or super-like (see below)               |

- **Mollie checkout:** `POST /api/v1/payments` `{ tier, redirectUrl }` or `{ pack, redirectUrl }` (a coin pack, never both) returns `{ paymentId, checkoutUrl }`; `GET /api/v1/payments/{id}` returns `{ status: "open" | "paid" | "failed" | "canceled" | "expired", tier, pack }` (one of the two is null). Price comes from the backend's tier/pack catalogue, never the client. `redirectUrl` must be `bamboo://…`, `http://localhost:8081` or an origin in server-only `PAYMENT_RETURN_ORIGINS`. The backend requires the Auth0 token, ties payments to the user, verifies Mollie status, and applies paid plans/packs transactionally. The key is `MOLLIE_API_KEY`, server-only; an organization access token (`access_…`) also needs `MOLLIE_PROFILE_ID` and is sent with `testmode: true`. The app polls status and refreshes its subscription/wallet.
- **Wallet (Shop tab):** three things. **Coins** are bought with money (the Mollie packs) and buy bamboo, lanterns and flutes. **Bamboo** (daily claim, monthly bonus, or bought with coins) is spent only on extra super-likes and extra undos, used after the daily tier limit (`429` only when no extras are left; likes are never extra). A **lantern** is a 30-minute boost on any plan; a **flute** shows who liked you for 24 hours on any plan. Catalogue and amounts: `expo/src/shop.ts`.

```ts
type Wallet = {
  coins: number;
  bamboo: number;
  lanterns: number;
  flutes: number;
  likesUnlockedUntil: string | null; // a flute is playing until then; null = not playing
  extraSuperLikes: number;
  extraUndos: number;
  nextDailyClaimAt: string | null; // null = claimable now; else the next local midnight
};
```

| Method | Path                   | Body                                                                       | Returns                                                                                                                                                                                                           |
| ------ | ---------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/me/wallet`           | –                                                                          | `Wallet`                                                                                                                                                                                                          |
| POST   | `/me/wallet/daily`     | –                                                                          | `Wallet`, +5 bamboo. `409` if already claimed on the user's local date                                                                                                                                            |
| POST   | `/me/wallet/purchases` | `{ itemId: "superLike1" \| "superLike3" \| "undo1" \| "undo5", clientId }` | `Wallet` with bamboo deducted and extras added. `400 "Not enough bamboo."` when short, `400` for an unknown item                                                                                                  |
| POST   | `/me/wallet/exchange`  | `{ itemId: "bamboo50" \| "bamboo220" \| "lantern" \| "flute", clientId }`  | `Wallet` with coins deducted and bamboo, a lantern or a flute added. `400 "Not enough coins."` when short, `400` for an unknown item                                                                              |
| POST   | `/me/wallet/lantern`   | `{ clientId }`                                                             | `Subscription`: uses one lantern and sets `boost.activeUntil` to 30 minutes from now, or 30 minutes after the running boost ends (extends it). Premium's weekly `availableAt` is untouched. `400` with no lantern |
| POST   | `/me/wallet/flute`     | –                                                                          | `Wallet`: uses one flute and sets `likesUnlockedUntil` 24 hours out. `400` with no flute, `409` while one is already playing                                                                                      |
| POST   | `/me/wallet/packs`     | `{ packId, paymentId }`                                                    | `Wallet`, +the pack's **coins**. Mock only (the app calls it after a paid pack payment, once per `paymentId`). The real backend credits the pack itself from Mollie's webhook and must not offer it               |

- Purchases, exchanges and lanterns carry a `clientId` (1 to 100 characters, new per spend). When the connection drops the app resends once with the same id; a repeated id charges nothing and returns the current `Wallet` (or `Subscription` for a lantern).
- While `likesUnlockedUntil` is in the future, `GET /me/likes-received` returns the `pandas` on any plan, not only Bamboo+ and Premium.
- Monthly bonus: moving to Bamboo+ credits 50 bamboo, to Premium 150 (the backend repeats it on each renewal).
- `POST /discover/{pandaId}/like` with `superLike` and `POST /discover/{pandaId}/undo` consume one extra when the daily limit is used up, before answering `429`.
- **Real backend:** create the payment server-side for the authenticated user, set `webhookUrl`, verify the payment status with Mollie itself before upgrading, and use Mollie customers, mandates and subscriptions for renewals (the mock only sets `renewsAt` one month ahead). Phone store releases need Apple/Google in-app purchases for digital subscriptions; Mollie is fine for web.
- **Reset time:** daily counters reset at the user's local midnight, so the server needs the timezone. The app should send it on every request as an `X-Timezone: Europe/Paris` header (IANA name; the mock uses the device clock). `resetsAt` is the next midnight in that zone.
- **What counts:** a like spends only a like and a super-like only a super-like (a super-like does not spend a like). An undo, of a like or of a pass, spends one undo and refunds the like or super-like it took back: a bought extra goes back to the wallet, a daily count goes back down if it is still the same day (after the local-midnight reset there is nothing to refund). Unmatching or blocking forgets the refund, so a later undo of that panda refunds nothing.
- `POST /discover/{pandaId}/like` counts one like (or one super-like with `superLike: true`) and answers `429 limit_reached` with perk `likes` or `superLikes` when the day's allowance is used. A like on an existing match is free.
- Premium **impostor radar**: the app flags red-species profiles with a hint on the card (reporting stays manual). The real backend may send a flag instead of `species` for Premium users only.
- A user with a running boost has `boosted: true` on their `Panda` (the app shows a "Boosted" flame) and comes first in others' `/discover`; the mock marks one panda as boosted.
- Paid users carry `tier` (`plus` or `premium`) on their `Panda`, shown as a badge (green leaf / gold star) next to the name in Discover, profile, Matches and chat.
- **Mock only:** `likeProfile` matches instantly, so "like back" on `/likes-received` does too; the mock's likers are a fixed list in `expo/src/api/index.ts`.

## Discover

| Method | Path                       | Body                      | Returns                    |
| ------ | -------------------------- | ------------------------- | -------------------------- |
| GET    | `/discover`                | –                         | `Panda[]`                  |
| POST   | `/discover/{pandaId}/like` | `{ superLike?: boolean }` | `{ match: Match \| null }` |
| POST   | `/discover/{pandaId}/pass` | –                         | `204`                      |

- `/discover` returns AI pandas and other users with a finished profile. Leave out: yourself, anyone you liked, passed, matched, unmatched, blocked, or who blocked you.
- Like on an **AI panda** → match right away. Like on a **user** → store the like; return a `Match` only when they already liked you (mutual), else `{ match: null }`.
- Passes call `/pass` and survive reloads.
- Filters (age, distance, interests) run in the app for now, using the saved `/me/preferences`; query params can come later.

## Matches

```ts
type Match = {
  id: string;
  pandaId: string; // the other side: an AI panda id or the other user's id
  matchedAt: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount: number; // messages from the other side you haven't read
  superLike?: boolean; // you super-liked them
};
```

| Method | Path                      | Body | Returns                                                                                                                                                               |
| ------ | ------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/matches`                | –    | `Match[]`, newest activity first. Each may carry `panda` (the other user's `Panda`), so the app can show people it has no local data for                              |
| DELETE | `/matches/{matchId}`      | –    | `204`. Unmatch: both sides lose the match and chat; the pair never shows in Discover again                                                                            |
| POST   | `/matches/{matchId}/undo` | –    | `204`. Like undone right after swiping: drop the like/match and let the profile show in Discover again. Only allowed while the chat has no messages (`409` otherwise) |

- Undo calls `/discover/{pandaId}/undo`; the server rejects it after chat messages exist.

## Messages

```ts
type Message = {
  id: string;
  matchId: string;
  sender: string; // sender's id; the app maps the logged-in user's id to "me"
  text: string; // suggest a 1000-char cap (the app has none yet); custom emojis travel as ":name:" tokens, store as-is; the caption when `photos` is set, may be empty then
  photos?: { url: string; width: number; height: number }[]; // 1 to 4 pictures; absent for text-only
  gift?: { kind: "bamboo" | "lantern" | "flute"; count: number }; // an item sent from the sender's wallet; `text` is empty then
  gif?: { url: string; width: number; height: number; title?: string }; // a Klipy GIF (`https://static.klipy.com/` only), `text` is its caption; never together with `photos`
  sentAt: string;
  read: boolean;
};
// The app adds a local `status` ("sending" | "sent" | "failed") to its own messages; the server doesn't store it.
```

| Method | Path                                           | Body                                                           | Returns                                                                        |
| ------ | ---------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| GET    | `/matches/{matchId}/messages?since=<ISO date>` | –                                                              | `Message[]` oldest first; with `since`, only newer ones                        |
| POST   | `/matches/{matchId}/messages`                  | `{ text, clientId, photos?, gift?, gif? }`                     | `Message`                                                                      |
| POST   | `/matches/{matchId}/messages/photos`           | `multipart/form-data`, field `photo` (jpeg/png/webp, max 5 MB) | `{ url, width, height }`. Upload first, then reference the results in `photos` |
| POST   | `/matches/{matchId}/read`                      | –                                                              | `204`, marks the other side's messages read, resets `unreadCount`              |

- `clientId`: a random id the app makes per message. Retrying a failed send reuses it, so the server must not store the same `clientId` twice in a match (return the existing message instead).
- `404` "This chat no longer exists." if the match was deleted or you're blocked.
- **Chat photos:** a message needs `text` or 1 to 4 `photos` (else `400`). Reject non-image types and more than 4 with `400`; store files in object storage, only `url`/`width`/`height` in Postgres. `GET` returns `photos` with URLs the other side can load.
- **Chat gifts:** a message may carry `gift` (a gift message has no text, photos or GIF: any of them with it is `400`; `count` is an integer 1 to 99; coins cannot be gifted). The server moves `count` of it from the sender's wallet to the recipient's (the other panda in the match; for a comment, the post's creator) in the same transaction that stores the message; a retry with the same `clientId` returns the stored message and deducts nothing. Fewer than `count` of the item in the wallet, or an unknown `kind`/`count`, is `400` with a message such as "You don't have any lanterns left." or "You only have 3 lanterns." and nothing is stored. Crediting the receiving user is up to the backend (the mock has no panda wallets, so nothing is credited). Match preview: `"🎁 Bamboo"` (`Lantern`, `Flute`).
- **Chat GIFs:** a message may carry `gif` (same shape as a Bamboon comment GIF, plus Klipy's `title`). `400` ("That GIF cannot be used.") when `gif` is not a `https://static.klipy.com/` URL with a positive size, and `400` when the message also has `photos`. Only the URL, size and title are stored; the GIF itself stays on Klipy. The AI panda is told `[they sent you a GIF: <title>]` and never gets the image.
- Match preview: a GIF message sets `lastMessage` to `"GIF: <caption>"`, or `"GIF"` without a caption. For a photo message set `lastMessage` to `"📷 <caption>"`, or `"📷 Photo"` / `"📷 N photos"` when there is no caption.

### Live updates

Polling for now; no websocket needed for the first version.

- Open chat: the app polls `GET .../messages?since=<last sentAt>` every ~3 s.
- Matches tab: polls `GET /matches` every ~15 s for new matches, previews and unread counts.
- Later upgrade: a websocket or SSE stream pushing the same `Message` objects; the shapes stay the same.

### AI pandas

- After the user's message is stored, the app calls `POST /matches/{matchId}/reply` (no body). The backend builds the bot's prompt from its `users` row (name, bio, trait, interests, `personality`; red pandas get the impostor secret), sends the last 20 messages to Paralon (`PARALON_*` in `backend/.env.local`), and stores the reply as a message from the bot. It returns `201` with the `Message`, and also marks the user's earlier messages read. If the latest message is already the bot's, it returns that one with `200`. The reply's `clientId` is `reply:<answered message id>`, so a retry never stores two. Errors: `400` when the other side is a real user or the chat is empty; `404` when the match is gone; `502` when the model fails; `503` without a key.
- The mock (no backend) asks `POST /api/chat` instead (Expo API route in `expo/src/app/api/chat+api.ts`, key on the server) and keeps the reply on the device. Both use the same prompt: keep `chat+api.ts` and `backend/internal/httpapi/reply.go` in step.
- Photos: the mock route sends the newest photo message's images to the model when `PARALON_VISION=1` (base64 data URLs, jpeg/png/webp, max 1.5 MB each, 4 MB total, at most 4; anything else gets `400`). The backend sends a note like "[they sent you 2 photos]" for every photo message, never the images.
- Typing indicator: only shown for AI pandas while the reply is pending; no endpoint needed.

## Safety

| Method | Path                | Body                            | Returns                                                                                                    |
| ------ | ------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET    | `/blocks`           | –                               | `{ pandaId: string; blockedAt: string; panda?: Panda }[]`, newest first                                    |
| POST   | `/blocks`           | `{ pandaId }`                   | `204`. Deletes any match and chat with them; hides both sides from each other everywhere                   |
| DELETE | `/blocks/{pandaId}` | –                               | `204`. Unblock: they can show in Discover again; the deleted match and chat stay deleted                   |
| POST   | `/reports`          | `{ pandaId, reason, details? }` | `204`. Saves the report, then blocks. `details` is optional free text, at most 500 characters (else `400`) |

- `reason` is one of: `"Impostor (not a giant panda)"`, `"Fake profile"`, `"Inappropriate photos"`, `"Harassment"`, `"Spam or scams"`, `"Inappropriate messages"`, `"Safety concern"`, `"Other"` (the app's report flow picks a category first, then one of these; only the reason is sent).
- Block, report, the blocked list and unblock all go through `src/api/`; the app keeps a cache of the blocked ids. Blocking deletes the pair's match/chat and swipes; unblocking makes the panda eligible for Discover again.

## Bamboon feed (BamBOOning)

```ts
type PostMedia =
  | { kind: "photo"; photo: Photo } // Unsplash photo: the credit must stay with it
  | { kind: "video"; video: PostVideo }; // official embed only, never downloaded
type PostVideo =
  | { provider: "youtube"; videoId: string }
  | { provider: "facebook"; href: string; source?: string }; // source = the page that posted it, for the credit ("SCMP")

type MoodPost = {
  id: string;
  pandaId: string; // the creator: a panda id, or "me" for a post the user made (always `locked: false` for its creator)
  caption: string; // may hold :emoji: tokens
  media: PostMedia;
  postedAt: string;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  requiredTier?: "plus" | "premium"; // a plan that meets it opens the post
  coinPrice?: number; // paying this many coins opens it for good
  locked: boolean; // computed for you: neither the plan nor a purchase opens it yet
};

type MoodComment = {
  id: string;
  postId: string;
  authorId: "me" | string; // "me" or the panda's id
  text: string; // may be empty when gif or gift is set
  gif?: { url: string; width: number; height: number; title?: string }; // Klipy URL as returned (https://static.klipy.com/ only)
  gift?: { kind: "bamboo" | "lantern" | "flute"; count: number }; // a tip sent with it, same shape as a chat gift
  parentId?: string; // replies only: the top-level comment they sit under (one level deep)
  replyToAuthorId?: string; // replies only: author id ("me" or a panda id) of the comment or reply that was answered
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
};
```

| Method | Path                        | Body                                            | Returns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------ | --------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/mood/posts`               | –                                               | `MoodPost[]`, newest first. Leave out posts by pandas you blocked or who blocked you                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| POST   | `/mood/posts`               | `{ photo, caption, coinPrice?, requiredTier? }` | `MoodPost` (`pandaId: "me"`, `media.kind: "photo"` with a `source: "user"` photo). One photo (the mock takes the same base64 JPEG/PNG/WebP data URL as a chat photo, max 1.5 MB; with the backend, upload it first like `POST /me/photos`). `400` with a message when there is no valid photo, the caption is over 300 characters, `coinPrice` is not a whole number of 5 to 100, or `requiredTier` is not `plus`/`premium`. A paywall is `coinPrice` and/or `requiredTier` (either opens the post); neither = free. Other users see the post in the feed, locked for them as usual                                                         |
| DELETE | `/mood/posts/{id}`          | –                                               | `204`. Only the creator's own posts: `403` for anyone else's, `404` when it does not exist. Its comments, likes and unlocks go with it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| PUT    | `/mood/posts/{id}/like`     | `{ liked: boolean }`                            | `MoodPost`. Idempotent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| POST   | `/mood/posts/{id}/unlock`   | –                                               | `Wallet`. Spends `coinPrice` coins; `400` "Not enough coins." or no `coinPrice`; paying twice is free                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| GET    | `/mood/posts/{id}/comments` | –                                               | `MoodComment[]`, newest first, replies included (the client groups them), without comments by blocked pandas and without replies whose parent is hidden; `commentCount` of the post counts replies too                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| POST   | `/mood/posts/{id}/comments` | `{ text?, gif?, gift?, replyTo?, clientId }`    | `MoodComment`. `403` on a locked post; `400` when empty (no text, gif or gift), over 300 characters, `gif` is not a `https://static.klipy.com/` URL with a positive size, or the `gift` is unknown or more than the wallet holds (nothing is stored); `404` when `replyTo` is not a visible comment of this post. `gift.count` leaves the sender's wallet once per `clientId` (the creator receives it with the backend; nothing in the mock). `replyTo` = id of the comment or reply that was tapped; the server sets `parentId` (its top-level parent) and `replyToAuthorId` (its author). The same `clientId` returns the stored comment |
| PUT    | `/mood/comments/{id}/like`  | `{ liked: boolean }`                            | `204`. Idempotent; `404` for an unknown comment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| GET    | `/me/earnings`              | –                                               | `CreatorEarnings`: `{ sharePercent: 80, totalCoins, posts: [{ postId, caption, photoUrl?, coinPrice, unlocks, coins }] }`. Posts are my own with a `coinPrice`, newest first; `totalCoins` is lifetime and survives deleting a post                                                                                                                                                                                                                                                                                                                                                                                                         |

- **Creator earnings:** when a viewer unlocks a post with coins, the creator's wallet gets `floor(price * 80 / 100)` coins (15 becomes 12). Plan-only posts (`requiredTier`, no `coinPrice`) earn nothing; viewers with the plan see them free. Deleting a post drops it from `/me/earnings` `posts` but keeps `totalCoins` and the coins. Mock only: pandas fake-unlock each coin-priced own post every 90 seconds (up to 6 per post), credited once on the next `GET /me/wallet` or `GET /me/earnings`.

- A locked post does not send its photo to clients that cannot see it: the backend sends the photo with empty `url`/`thumbUrl` (videos keep their public embed id); the mock sends it so the card can show a blurred preview.
- **Chat photos (backend):** a message's `photos` must be uploads to that chat by the sender (`POST /matches/{id}/messages/photos`, `400` otherwise); the server stores the object key and signs a fresh one-hour URL on every read.
- **Backend specifics:** `POST /mood/posts` is multipart (`photo` file, JPEG/PNG/WebP up to 5 MB, plus `caption`, `coinPrice`, `requiredTier` fields); the photo's object key is stored and its URL signed on each read. A `coinPrice` must also be a multiple of 5 (the presets). Posts carry `panda` (the creator's `Panda`, except on your own) and comments carry `author`, which the app keeps for `getPandaById`. A coin unlock credits the creator, adds to `creator_earnings` and creates an `earnings` notification (and push). A comment may hold text, a GIF and a gift together.
- Reaction GIFs come from Klipy through the app's own server route `GET /api/gifs` (`src/app/api/gifs+api.ts`, key `KLIPY_API_KEY`); the backend only stores the `{ url, width, height, title? }` the app sends, and accepts only `https://static.klipy.com/` URLs (`400` otherwise).

## Database schema

The PostgreSQL schema is versioned in [`database/migrations/`](../database/migrations/). Apply migrations in numeric order to a development branch before promoting them; `schema_migrations` records applied versions. No framework-specific migration runner is wired because the REST backend is separate. `0004_unify_profiles_into_users.sql` moves profile fields into `users`, adds `is_bot` and PostGIS geography, and removes the separate `profiles` table. The schema covers:

- Identity and settings: `users` (human and bot profiles), `photos`, `user_preferences`, `privacy_settings`, `notification_settings`, `push_tokens`.
- Discovery and chat: `swipes`, `matches`, `match_read_states`, `messages`, `blocks`, `reports`, `app_notifications`.
- Entitlements and wallet: `subscriptions`, `daily_usage`, wallet balances on `users`, `payment_records`, `creator_earnings`.
- Bamboon feed: `mood_posts`, `mood_post_likes`, `mood_post_unlocks`, `mood_comments`, `mood_comment_likes`.

Auth0 remains the identity provider; a human `users.id` is the Auth0 `sub`, while bot users have application-generated ids and `is_bot = true`. The API returns the contract's `kind: "ai" | "user"` by mapping from `is_bot`. Store coordinates in `users.coordinates` as PostGIS `GEOGRAPHY(Point, 4326)` (longitude, latitude); keep `users.location` for the display city/country. Uploaded files belong in object storage; Postgres stores their URLs and metadata. The API must perform wallet, payment, and usage changes transactionally and enforce authorization before reading or writing these tables.

- `distanceKm` is computed from `lat`/`lng` of both profiles; the app sends `coords` with the profile (mock pandas have them too). Without user coords, fall back to a default.

## Not covered yet

- The user's own Notes status: `GET/PUT /me/status`. Others see it as `Panda.status` unless `showStatus` is off.
