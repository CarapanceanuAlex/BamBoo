# BamBoo design system

Browsable version (previews, tokens, assets): https://claude.ai/artifact/DjgNgZVqhrxeFNs3vFyR5x

Source of truth in code: `expo/src/theme.tsx` (colors, `shadowStyle`), `expo/tailwind.config.js`, `expo/src/components/`. Follow this file for new UI and for the Flutter port.

## Colors

Switch automatically with light/dark. Use the Tailwind class; use `useAppTheme().colors` only for raw values (icon `color`, shadows, `StatusBar`).

| Token           | Light                    | Dark                  | Tailwind                      | Use                                          |
| --------------- | ------------------------ | --------------------- | ----------------------------- | -------------------------------------------- |
| `background`    | `#f8faf1`                | `#171d19`             | `bg-background`               | Page ground                                  |
| `card`          | `#fffefb`                | `#222a24`             | `bg-card`                     | Cards, modals, bubbles, nav, inputs          |
| `card-overlay`  | `rgba(255,254,251,0.97)` | `rgba(34,42,36,0.97)` | `bg-card-overlay`             | Panels over photos                           |
| `primary`       | `#206438`                | `#8abf91`             | `bg-primary` `text-primary`   | Brand: buttons, links, borders, selected     |
| `primary-dark`  | `#194a2b`                | `#6ba575`             | `bg-primary-dark`             | Deeper emphasis                              |
| `on-primary`    | `#ffffff`                | `#171d19`             | `text-on-primary`             | On primary fills                             |
| `secondary`     | `#dcecc5`                | `#303e33`             | `bg-secondary`                | Active tab pill, highlighted rows            |
| `accent`        | `#a88339`                | `#b99b60`             | `border-accent` `text-accent` | Super-like star, SUPER stamp, frame hairline |
| `gold`          | `#946a08`                | `#e0bd62`             | `bg-gold` `border-gold`       | Premium / paid plans only                    |
| `on-gold`       | `#ffffff`                | `#171d19`             | `text-on-gold`                | On gold fills                                |
| `lucky`         | `#c4341b`                | `#db725c`             | `text-lucky`                  | Boosted tag, liked heart                     |
| `ink`           | `#202620`                | `#e8eee7`             | `text-ink` `bg-ink`           | Body text, avatars, seals, scrim             |
| `muted`         | `#697267`                | `#aab5aa`             | `text-muted`                  | Secondary text, inactive icons               |
| `border`        | `#c7d4b8`                | `#536354`             | `border-border`               | Hairlines, dividers                          |
| `border-strong` | `#7f9071`                | `#72857a`             | `border-border-strong`        | Control borders: inputs, search, composer    |
| `danger`        | `#b23e32`                | `#ed8578`             | `text-danger`                 | Errors, destructive, PASS                    |
| `shadow`        | `#293b2b`                | `#000000`             | via `shadowStyle`             | Soft shadows                                 |
| `shadow-deep`   | `#000000`                | `#000000`             | via `shadowStyle`             | Seal and badge shadows                       |
| `lantern-glyph` | `#fff4d4`                | `#fff4d4`             | `text-lantern-glyph`          | Cream glyph on ink                           |
| `lacquer`       | `#a82a16`                | `#8a2a1c`             | `bg-lacquer` `text-lacquer`   | Shop red envelope, ribbons, lantern dots     |
| `paper`         | `#fff3d9`                | `#2b2a21`             | `bg-paper`                    | Shop warm card tint                          |

A new color goes into `ThemeColors`, both palettes and `tailwind.config.js`. Opacity modifiers (`bg-primary/40`) do not work (CSS variables): use `opacity-40` on the element.

Contrast (light / dark): `accent` 3.5:1 / 5.6:1 on `card` (large text and icons only, 3:1); `gold` 4.8:1 / 8.2:1 on `card`; `border-strong` 3.4:1 / 3.8:1 on `card` and 3.3:1 / 4.4:1 on `background`. `muted` on `secondary` is 4.0:1 (light), so text on a `secondary` row uses `ink` (paywall highlighted perk). `lacquer` carries `lantern-glyph` text at 6.4:1 / 7.9:1; `paper` holds `ink` 14.0:1 / 12.2:1 and `muted` 4.5:1 / 6.8:1 (no `gold` text on it in light, 4.4:1). `border` is decorative only (1.5:1 light, 2.3:1 dark).

## Type scale

System font, no font files. Sizes are named Tailwind classes (`text-title` …) defined in `expo/tailwind.config.js` as `calc(Npx * var(--text-scale))`, so they follow the user's Text size (Small 0.875, the default; Medium 1, Large 1.125, Extra large 1.25) on web and native. Never write `text-[Npx]` for text. Line heights are `leading-body` 22, `leading-bubble` 21, `leading-meta` 15, `leading-input` 20 (scaled the same way).

| Style       | Size / weight | Use                                  |
| ----------- | ------------- | ------------------------------------ |
| `title`     | 29 / 800      | Screen titles (header row)           |
| `card-name` | 28 / 800      | Panda name on card, swipe stamps     |
| `heading`   | 22 / 800      | State titles, modal title, chat name |
| `section`   | 20 / 800      | Plan name, section headings          |
| `button`    | 16 / 700      | Buttons, menu and toggle labels      |
| `body`      | 15 / 400, 22  | Reading text (21 in bubbles)         |
| `label`     | 14 / 700      | Chip and field labels                |
| `caption`   | 13 / 400      | Subtitles, descriptions, errors      |
| `meta`      | 12 / 700      | Tags, counts, nav labels, credits    |
| `micro`     | 11 / 700      | "Ad" tag only                        |

Also `lead` 18 / 800 (Account names) and two one-offs, `hero-glyph` 96 and `seal-glyph` 19: do not add more. `micro` 11 is the Ad tag only; counts and photo tags use `meta` 12.

## Spacing, radii, layout

- UI size (Account > Appearance, same four steps) sets the root `rem` to 16 x scale, so every rem-based class (`p-6`, `gap-2`, `min-h-11`) grows with it; raw numbers in `style` (icons, avatars, images) use `useAppTheme().ui(px)`. Arbitrary px values (`px-[18px]`, `rounded-[7px]`) stay fixed. The bottom nav and swipe math stay at default size.
- Spacing (Tailwind steps): `gap-1` 4, `gap-2` 8, `gap-3` 12, `p-4` 16, `mt-5` 20, `p-6` 24, `p-7` 28 (default Card), `px-[18px]` screen gutter. Half steps (`py-2.5`, `px-1.5`) are fine; pills may use 1 to 2px vertical padding (`py-[2px]`).
- Radii: `rounded-full` (anything tappable, avatars, tags), `rounded-[7px]` Card (signature; PandaCard, swipe card, plan cards), `rounded-[11px]` frame and paywall plan ring (nested: Card 7 + padding + border), `rounded-md` 6 tab pill/banner/thumbs, `rounded-2xl` 16 bubbles, `rounded-3xl` 24 composer, `rounded-[3px]` seals and Ad tag.
- Sizes: app max width 448, modal max width 400, touch targets at least 44 (`min-h-11`), Button 52, header row 44 (`mt-3 h-11`), bottom nav 83 + safe area.

## Shadows

Always `boxShadow: shadowStyle(colors.shadow, { y, blur, opacity })`. Never `elevation` or `shadow*` props.

| Name      | y   | blur | opacity | Where                        |
| --------- | --- | ---- | ------- | ---------------------------- |
| `frame`   | 10  | 17   | 0.18    | large TierBadge              |
| `seal`    | 2   | 3    | 0.18    | InkSeal (uses `shadowDeep`)  |
| `section` | 5   | 9    | 0.10    | Account sections, plan cards |
| `tab`     | -4  | 12   | 0.12    | Bottom nav                   |
| `swipe`   | 3   | 10   | 0.25    | Dragged swipe card           |

## Components

Reuse before writing new markup. Props and previews: see the artifact.

- Actions: `Button` (`primary` = main action; `secondary` = alternative; `gold` = paid-plan and Shop purchase actions; `danger` = destructive actions, outlined in `danger` (Delete account, under Log out); `loading`, `disabled`, `icon`; compact via `className` with `min-h-[44px] py-2`), `Chip` (`role` radio/checkbox), `TextField`, `ToggleRow`, `MenuRow`.
- Content: `Card`, `PandaAvatar`, `PandaCard` (+ photo credit), `MatchRow`, `PandaRow`, `NotesRow`, `MessageBubble`, `AiTag`, `InterestPicker`, `SwipeCard` / `SwipeDeck`.
- Feedback: `EmptyState`, `ErrorState`, `LoadingState`, `FieldError`, `AppModal`, `SwipeBurst`.
- Navigation: `BottomNav`, `ChatHeader`, `SettingsScreen`.
- Brand: `Decor` (`SumiBackdrop`, `BambooCanopy`, `BambooTabStripe`, `InkSeal`), logos, emojis.
- `TopFade`: the scene's top strip is solid `background` over the status bar, then fades to clear over the 42px spacer; scrolling pages scroll under it (`useScrollUnderTop`) instead of being cut on a hard line. On every tab and pushed screen.
- Paid tiers: `TierBadge`, `AdCard` (Free plan deck card, every 6th: blurred Unsplash photo with credit + gold "See plans in the Shop", or the "Earn & spend!" art (`assets/promotion.png`) + Shop button; every ad leads to the Shop; "Ad" tag; swipe right opens the Shop, left or up dismisses it), `LikedYouRow`, `BoostRow`, paywall plan cards. Prices come from `expo/src/tiers.ts` only.
- Currency: `BambooCounter` (no pill: a 40px bamboo `CurrencyIcon` + the balance in `text-heading`, then a 32px coin + the coin balance in `text-section`, top left of every tab, 44px target, one link that opens the Shop; plain on the Shop itself; only the bamboo part is the fly target, a purchase counts it down with a floating `−amount` in `danger`, a credited coin pack counts the coins up), `CurrencyIcon` (`Decor.tsx`) draws the Shop art: `bamboo` (`assets/bamboo-currency.png`, the bamboo bundle) wherever bamboo is shown or spent, `coin` (`assets/coin-currency.png`, the panda coin, bought with money) for coin balances, packs and exchange prices, `lantern` (`assets/lantern.png`, 30-minute boost) and `flute` (`assets/flute.png`, 24 hours of seeing who liked you) for those items. In a `Button`, pass it as `leading`. Perk lists keep line icons (`grass`) so they match the other perks.

## Patterns

- Tab screen: transparent scene, no title row, content starts at `mt-3`, bottom padding `useBottomNavHeight()` plus a margin.
- Pushed screen: `PushedScene` (opaque, own backdrop), header row `mt-3 h-11 flex-row items-center` with back arrow (26px, `primary`, 44px target) and a left-aligned 29px `title`; a right-hand ⋯ button is the same 26px `primary` icon in a 44px target (Profile). Back is `router.back()`, with `router.replace` fallback for deep links.
- Chat header (`ChatHeader`): same arrow and ⋯ (26px), centered avatar + name at `heading` 22 (the avatar header is the one exception to the 29px title) + tier and AI tags.
- Swipe pages (`SwipePager` + `PagerDots`): onboarding slides and payment success, full screen (welcome page with the seal; one perk per page: a 72px `primary` circle icon, `gold` for Premium-only perks, `title` name, the tier's value in `lead` `primary`, a one-line pitch; last page: "Ready to find your bookie?" with Start swiping; dots plus a Next link until the last page). Pages follow the finger or mouse, a quarter width or a flick turns them, 260ms settle (instant under reduced motion).
- Step flow (`report.tsx`): a sheet with a header row (back arrow on steps 2+, centered 26px icon, `primary` Cancel text), a 3-part progress bar (`h-1.5` segments, done and current in `primary`, others `border`, `meta` labels below; the bar's one label reads "Step n of 3"), then one centered `heading` question per step with a `muted` paragraph, outlined radio rows (`rounded-[7px] border-2`, selected = `primary` border + `secondary` fill + filled radio icon) and a full-width bottom `Button` ("Next", disabled until a choice; last step is the action). Steps slide in from the side (fade under reduced motion); the body scrolls and sits in a `KeyboardAvoidingView`.
- Settings screen: `SettingsScreen` with `MenuRow` / `ToggleRow` / `Card`; optional `headerAction` text button on the right.
- Modal: `AppModal`, primary Button first, secondary below, 12px gaps.
- Empty / error / loading: `EmptyState` and `ErrorState` take a custom `emoji` and one action; `LoadingState` has role `progressbar`. Show only `ApiError` messages.
- Photos: Unsplash credit ("Photo by <author> on Unsplash") always with the photo; uploaded photos need none. Photos have an `ink` ground.
- Navigate with `useRouter()` in `onPress`, not `Link asChild`. Image sizes go on `style`, not `className`.

- Shop (`shop.tsx`): hero card on `paper` with sumi backdrop, bamboo canopy, slow mist bands and a red "竹" seal; the daily claim is a `lacquer` red envelope with a cream button (claimed: calm `paper` card with time until reset); hero shows bamboo and coin balances plus extras, lantern and flute pills; section order: hero/claim, Exchange (coins to bamboo, lantern, flute), Spend (bamboo), Your treasures (owned lanterns and flutes with use buttons and time left), Get coins (packs), Plans; section titles = lantern dot + title + thin accent line; exchange, spend, treasure, pack and plan cards are `paper` with an `accent` hairline (plans: gold / primary / border-strong by tier); packs carry `lacquer` ribbons and the best-value pack a `gold` border and glow.

## Motion

- Swipe stamps grow in from 1.4x near the commit distance (30% of width), then punch to 1.18x. LIKE is `primary` tilted -12deg, PASS `danger` +12deg, SUPER `accent`.
- Cards behind sit 12px lower, 5% smaller and fainter per level. `SwipeBurst` on commit, haptics via `expo-haptics`.
- Bamboo claim and exchange for bamboo: 8 to 16 bundles (more for bigger amounts) burst from the Claim or exchange button and arc into the counter (70ms apart, 700ms flight, shrink to 60%); each landing bumps the pill (1 to 1.15 to 1, spring) and a light haptic, and advances the number from old to new, ending on the real balance. A credited coin pack only counts the coin numbers up (hero and counter), no flight.
- Shop mist drifts 80px over 14s, back and forth; static under reduced motion.
- Leaf gust: a fast swipe anywhere (at least 60px, 900px/s at the end) blows 12 `leaf.png` leaves (14 to 72px, mostly small) in from the edge, the way the finger moved, once the swipe ends: they cover a third to two thirds of the screen (never the far side), 0 to 250ms stagger, 0.9 to 1.35s flight, 180 to 720deg spin, side-to-side flutter, quick fade in and a long fade out; 450ms cooldown, at most 3 gusts at once; off under reduced motion.
- Purchase burst: after an exchange or a credited coin pack, 22 icons of the bought currency (22 to 64px, mostly mid-size) rise from below the bottom edge past the top: 0 to 700ms stagger, 1.3 to 1.9s rise (ease out), 8 to 30px side drift, ±60deg spin, quick fade in, fade out over the last quarter; at most 3 bursts at once; none under reduced motion.
- Purchase buttons (`Button shiny`): a `lantern-glyph` band at 35% sweeps across every 2.7s (0.9s sweep), and 7 four-point sparkles twinkle (1.4s, staggered; cream on the button, `gold` around it); none under reduced motion or while disabled.
- Reduced motion: no scale, tilt or burst; use fades. Pressed controls drop to 80% opacity.

## Accessibility

- Text at least 4.5:1 on its ground in both themes (3:1 for large text and control borders); see the known misses above.
- Touch targets at least 44px; use `hitSlop` on small icons.
- Every `Pressable` has `accessibilityRole`; add `accessibilityLabel` unless its text names it. Errors use role `alert`, titles role `header`. Decorative images use `decorativeA11y`.
- Never rely on color alone: errors carry words, tiers carry badges and labels.

## For the Flutter port

- Build one `ThemeExtension` with the 19 colors for light and dark (same values as above); default text style is the platform font.
- Mirror the radii and spacing tables as constants; Cards are 2px `primary` border, 7px radius, `card` fill.
- Shadows: one `BoxShadow` per row above, color = `shadow` at the given opacity.
- Reuse the PNGs from `assets/` (logos, bamboo decor, sumi backdrops, 21 emojis); the dark backdrop is a separate image, not a filter.
- Build the same components under the same names; copy the tier table and limits from `expo/src/tiers.ts`.
- Icons: MaterialCommunityIcons names have Flutter equivalents (`material_design_icons_flutter`); keep the same names.
- Respect reduced motion (`MediaQuery.disableAnimations`) and the 44px target.
