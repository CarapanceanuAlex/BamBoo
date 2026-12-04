// Picks Unsplash panda photos for pandas that have none and updates src/data/photos.json. The app never calls the API.
// @ts-expect-error no @types/node here (no new deps); Bun provides node:fs.
import { readFileSync, writeFileSync } from "node:fs";

import { pandas } from "../src/data";

const key = process.env.UNSPLASH_ACCESS_KEY;
if (!key) {
  console.error("Missing UNSPLASH_ACCESS_KEY. Put it in expo/.env.local.");
  process.exit(1);
}

const PHOTOS_PER_PANDA = 3;
const MAX_PAGES = 3;
const utm = "utm_source=bamboo&utm_medium=referral";
const EXCLUDE_IDS = ["Mhg0GAjCsus", "W9vEjWGYi1o", "RitXLsIRbb0"];
const BAD_ALT =
  /mask|stuffed|toy|plush|red panda|baby panda|cub|costume|statue|figurine|drawing|cartoon/i;
// Red pandas: "red panda" results are wanted, so only the lookalikes are dropped.
const BAD_ALT_RED =
  /giant|mask|stuffed|toy|plush|costume|statue|drawing|cartoon|raccoon/i;
const species = {
  giant: { query: "giant panda", bad: BAD_ALT, fallbackAlt: "Giant panda" },
  red: { query: "red panda", bad: BAD_ALT_RED, fallbackAlt: "Red panda" },
};
const headers = { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" };

type Result = {
  id: string;
  alt_description: string | null;
  urls: { regular: string; small: string };
  user: { name: string; links: { html: string } };
  links: { html: string; download_location: string };
};

const photosUrl = new URL("../src/data/photos.json", import.meta.url);
type Photo = {
  id: string;
  url: string;
  thumbUrl: string;
  alt: string;
  author: string;
  authorUrl: string;
  unsplashUrl: string;
};
// Incremental: pandas that already have photos keep them.
const out: Record<string, Photo[]> = JSON.parse(
  readFileSync(photosUrl, "utf8"),
);
const used = new Set<string>(EXCLUDE_IDS);
for (const list of Object.values(out)) for (const p of list) used.add(p.id);

let written = 0;
for (const kind of ["giant", "red"] as const) {
  const todo = pandas.filter(
    (p) => p.species === kind && !(out[p.id]?.length > 0),
  );
  if (todo.length === 0) continue;
  const { query, bad, fallbackAlt } = species[kind];

  const results: Result[] = [];
  const needed = todo.length * PHOTOS_PER_PANDA;
  for (let page = 1; page <= MAX_PAGES && results.length < needed; page++) {
    const res = await fetch(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=30&page=${page}&orientation=portrait&content_filter=high`,
      { headers },
    );
    if (!res.ok) {
      console.error(`Unsplash search failed on page ${page}: ${res.status}`);
      process.exit(1);
    }
    const data = (await res.json()) as { results: Result[] };
    for (const r of data.results) {
      if (used.has(r.id) || bad.test(r.alt_description ?? "")) continue;
      used.add(r.id);
      results.push(r);
    }
  }
  if (results.length < needed) {
    console.warn(
      `Only ${results.length} usable ${query} photos for ${needed} slots.`,
    );
  }

  let next = 0;
  for (const panda of todo) {
    out[panda.id] = [];
    for (let i = 0; i < PHOTOS_PER_PANDA && next < results.length; i++) {
      const r = results[next++];
      // Unsplash requires a download ping for every photo we use.
      // A failed ping must not lose the photos picked so far.
      await fetch(r.links.download_location, { headers }).catch(() =>
        console.warn(`Download ping failed for ${r.id}; continuing.`),
      );
      out[panda.id].push({
        id: r.id,
        url: r.urls.regular,
        thumbUrl: r.urls.small,
        alt: r.alt_description ?? fallbackAlt,
        author: r.user.name,
        authorUrl: `${r.user.links.html}?${utm}`,
        unsplashUrl: `${r.links.html.split("?")[0]}?${utm}`,
      });
      console.log(`${panda.id} ${r.id}: ${r.alt_description}`);
      written++;
    }
  }
}

writeFileSync(photosUrl, `${JSON.stringify(out, null, 2)}\n`);
console.log(`Wrote ${written} new photos.`);
