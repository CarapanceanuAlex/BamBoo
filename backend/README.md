# BamBoo API

The Go API verifies Auth0 access tokens and reads/writes the Neon database. It
expects the schema from `database/latest_schema.sql` to already be applied.

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Set `DATABASE_URL` to the pooled connection string for the
   `dev-bamboo-finalv1` Neon branch. Keep it private.
3. Create an Auth0 Machine-to-Machine application authorized for the Auth0
   Management API. Give it `update:users` and `delete:users`, then set
   `AUTH0_MANAGEMENT_CLIENT_ID` and `AUTH0_MANAGEMENT_CLIENT_SECRET`.
   Email changes and account deletion are unavailable until these are set.
4. Set `MOLLIE_API_KEY`. For an organization access token, also set
   `MOLLIE_PROFILE_ID=pfl_...`. Add extra payment return origins to
   `PAYMENT_RETURN_ORIGINS` as comma-separated origins. Payments are unavailable
   until Mollie is configured.
5. If Expo web uses a different origin from `http://localhost:8081`, set
   `CORS_ALLOWED_ORIGINS` to that exact origin (or comma-separated origins).
6. Get `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, and
   `AWS_REGION` for the linked Neon branch with `neon env pull`, and put them in
   `.env.local`. Keep them private. `PROFILE_PHOTO_BUCKET` defaults to
   `profile-photos`.
7. In Auth0, create a **Post Login Action**, add it to the Login flow, and
   publish it. It must add the user's email to the access token as
   `https://api.bamboo/email`. For example:

   ```js
   exports.onExecutePostLogin = async (event, api) => {
     if (event.user.email) {
       api.accessToken.setCustomClaim(
         "https://api.bamboo/email",
         event.user.email,
       );
     }
   };
   ```

   The API does not trust an email sent by the app.

8. From this directory, run:

   ```powershell
   go run ./cmd/server
   ```

The liveness endpoint is `GET /healthz`, the database readiness endpoint is
`GET /readyz`, and the protected account endpoints include `GET /api/v1/me`,
`PUT /api/v1/me/email`, `GET/PUT /api/v1/me/preferences`,
`GET/PUT /api/v1/me/privacy`, `GET/PUT /api/v1/me/status`, `GET/PUT /api/v1/me/notification-settings`,
and `DELETE /api/v1/me`. Profile photo endpoints are `PUT /api/v1/me/profile`,
`POST /api/v1/me/photos`, and `DELETE /api/v1/me/photos/{photoID}`. Photo
uploads accept JPEG, PNG, or WebP files up to 10 MB; the bucket stays private
and the API returns temporary signed read URLs.

Discovery endpoints are `GET /api/v1/discover`,
`POST /api/v1/discover/{pandaID}/like`,
`POST /api/v1/discover/{pandaID}/pass`, and
`POST /api/v1/discover/{pandaID}/undo`. The app sends `X-Timezone` so daily
limits reset at the user's local midnight.

Safety endpoints are `GET /api/v1/blocks`,
`POST /api/v1/blocks`, `DELETE /api/v1/blocks/{pandaID}`, and
`POST /api/v1/reports`.

Match and chat endpoints are `GET /api/v1/matches`,
`DELETE /api/v1/matches/{matchID}`,
`GET /api/v1/matches/{matchID}/messages`,
`POST /api/v1/matches/{matchID}/messages`,
`POST /api/v1/matches/{matchID}/messages/photos`,
`POST /api/v1/matches/{matchID}/read`, and
`POST /api/v1/matches/{matchID}/reply`. Reply asks the bot in the chat to
answer through Paralon and stores the reply; it needs `PARALON_API_KEY` (see
`.env.example`), and without it bots don't reply.

`GET /api/v1/gifs` searches GIFs through Klipy; it needs `KLIPY_API_KEY` (see
`.env.example`), and without it the apps hide the GIF button.

Subscription and payment endpoints are `GET /api/v1/me/subscription`,
`POST /api/v1/me/boost`, `POST /api/v1/payments`, and
`GET /api/v1/payments/{paymentID}`. Payment status is verified with Mollie and
paid subscriptions or coin packs are applied in Neon transactionally.

Wallet endpoints are `GET /api/v1/me/wallet`,
`POST /api/v1/me/wallet/daily`, `POST /api/v1/me/wallet/purchases`,
`POST /api/v1/me/wallet/exchange`, `POST /api/v1/me/wallet/lantern`, and
`POST /api/v1/me/wallet/flute`.

`GET /api/v1/me/likes-received` lists who liked the user; profiles are sent
only with Bamboo+, Premium or a playing flute. Matches and blocks include the
other user's profile. Discover, matches, blocks and likes apply the other
user's privacy settings (paused users leave Discover; hidden status and
distance are left out). Wallet spends need `database/migrations/0009_wallet_operations.sql`.

Bamboon endpoints are `GET/POST /api/v1/mood/posts`,
`DELETE /api/v1/mood/posts/{postID}`, `PUT /api/v1/mood/posts/{postID}/like`,
`POST /api/v1/mood/posts/{postID}/unlock`,
`GET/POST /api/v1/mood/posts/{postID}/comments`,
`PUT /api/v1/mood/comments/{commentID}/like` and `GET /api/v1/me/earnings`.
Post photos go in the same private bucket under `mood/`. Comments with a gift
and text need `database/migrations/0010_comment_gift_with_text.sql`.

`database/migrations/0011_seed_bots.sql` adds five bot pandas (the app's p1, p2,
p3, p4 and the red-panda impostor p9) with their Unsplash photos and Bamboon
posts, so Discover, chats and the feed are not empty. It is safe to run twice.
`0012_more_bots.sql` adds 50 more bots (profiles and photos, no posts), also safe to run
twice.

Notification endpoints are `GET /api/v1/me/notifications?after=<id>` and
`POST /api/v1/me/push-tokens`. A like that makes a match, or a super-like,
adds an event to the other user's feed and sends an Expo push to their phones;
chat messages are pushed too. Pushes follow the user's notification settings.
Phones only get a token when the Expo app has an EAS project id
(`bunx eas-cli init` in `expo/`).
