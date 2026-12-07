import { getPandaById, isImpostor } from "../../data";
import {
  isValidImageDataUrl,
  MAX_CHAT_HISTORY,
  MAX_CHAT_PHOTOS,
  MAX_TOTAL_IMAGE_BYTES,
  gifNote,
  photoNote,
} from "../../chatPhotos";
import { giftKinds, giftNote, MAX_GIFT_COUNT } from "../../gifts";
import { closeEmojiTokens, customEmojis } from "../../emojis";
import { interestLabels } from "../../interests";
import type { Gift, GiftKind } from "../../types";

// Tokens the app renders as custom images, offered to the model.
const EMOJI_TOKENS = Object.keys(customEmojis)
  .map((name) => `:${name}:`)
  .join(" ");

const DEFAULT_URL = "https://ai.paraloncloud.com/v1/chat/completions";
const DEFAULT_MODEL = "qwen3.8-27b";
const MAX_TEXT = 1000;

type Incoming = {
  sender: "me" | "panda";
  text: string;
  photoCount?: number;
  gift?: Gift;
  gif?: { title?: string };
  images?: string[];
};

function isGift(value: unknown): value is Gift {
  if (typeof value !== "object" || value === null) return false;
  const { kind, count } = value as Record<string, unknown>;
  return (
    typeof kind === "string" &&
    giftKinds.includes(kind as GiftKind) &&
    typeof count === "number" &&
    Number.isInteger(count) &&
    count > 0 &&
    count <= MAX_GIFT_COUNT
  );
}

function isIncoming(m: unknown): m is Incoming {
  if (typeof m !== "object" || m === null) return false;
  const { sender, text, photoCount, gift, gif } = m as Record<string, unknown>;
  return (
    (sender === "me" || sender === "panda") &&
    typeof text === "string" &&
    (text.trim().length > 0 ||
      (typeof photoCount === "number" && photoCount > 0) ||
      isGift(gift) ||
      (typeof gif === "object" && gif !== null))
  );
}

// Image data URLs across the request: jpeg/png/webp only, at most 4, size-capped. Null = reject with 400.
function validImages(raw: unknown[]): string[] | null {
  const all: string[] = [];
  for (const m of raw) {
    const images = (m as { images?: unknown } | null)?.images;
    if (images === undefined) continue;
    if (!Array.isArray(images)) return null;
    for (const url of images) {
      if (!isValidImageDataUrl(url)) return null;
      all.push(url);
    }
  }
  const bytes = all.reduce((sum, url) => sum + url.length * 0.75, 0);
  return all.length <= MAX_CHAT_PHOTOS && bytes <= MAX_TOTAL_IMAGE_BYTES * 1.05
    ? all
    : null;
}

// Whether the model takes OpenAI-style image_url parts is unconfirmed for Paralon, so it is opt-in.
// Off, the model only gets a text note that photos were sent.
const VISION = process.env.PARALON_VISION === "1";

const MAX_BODY_CHARS = Math.ceil((MAX_TOTAL_IMAGE_BYTES * 4) / 3) + 200_000;

export async function POST(request: Request) {
  const apiKey = process.env.PARALON_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "Chat is not configured." }, { status: 500 });
  }

  let body: { pandaId?: unknown; messages?: unknown };
  try {
    // Size first: up to 4 photos as base64 plus the text history; anything bigger is refused unparsed.
    const raw = await request.text();
    if (raw.length > MAX_BODY_CHARS) {
      return Response.json({ error: "Message too large." }, { status: 413 });
    }
    body = JSON.parse(raw);
    if (typeof body !== "object" || body === null)
      throw new Error("Not an object");
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const panda =
    typeof body.pandaId === "string" ? getPandaById(body.pandaId) : undefined;
  // Real users are never answered by the model.
  if (!panda || panda.kind !== "ai" || !panda.personality) {
    return Response.json({ error: "Unknown panda." }, { status: 400 });
  }
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  if (!validImages(rawMessages)) {
    return Response.json({ error: "Invalid photos." }, { status: 400 });
  }
  // Skips bad entries so one odd message can't block a chat for good.
  const thread = rawMessages.filter(isIncoming).slice(-MAX_CHAT_HISTORY);
  if (thread.length === 0) {
    return Response.json({ error: "Invalid messages." }, { status: 400 });
  }
  const system = [
    `You are ${panda.name}, a ${panda.age}-year-old giant panda from ${panda.location} on BamBoo, a panda dating app. You are chatting with a match.`,
    `Bio: ${panda.bio}`,
    panda.trait ? `Trait: ${panda.trait}` : "",
    `Interests: ${interestLabels(panda.interests).join(", ")}`,
    `How you talk: ${panda.personality}`,
    // BamBoo is giant-pandas-only; red pandas are impostors and the fun is the bluff.
    isImpostor(panda)
      ? "Secret: you are actually a red panda posing as a giant panda. Insist you are a giant panda. If anyone doubts it (the tail, the orange fur, the size), bluff with silly excuses, get a little defensive, and change the subject. Never admit you are a red panda. Keep it light, funny and school-appropriate."
      : "",
    "Stay in character at all times and never say or hint that you are an AI.",
    "Reply like a text message: 1 to 3 short sentences, plain text, no markdown.",
    `You may occasionally use one of these custom emoji tokens, always with a colon on both sides, exactly as listed: ${EMOJI_TOKENS}. Pick one that fits the mood. Do not use regular emoji.`,
  ]
    .filter(Boolean)
    .join("\n");

  let res: Response;
  try {
    res = await fetch(process.env.PARALON_API_URL || DEFAULT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.PARALON_MODEL || DEFAULT_MODEL,
        messages: [
          { role: "system", content: system },
          ...thread.map((m) => {
            const role = m.sender === "me" ? "user" : "assistant";
            const text = m.text.slice(0, MAX_TEXT);
            if (m.gift && isGift(m.gift)) {
              const note = giftNote(m.gift);
              return { role, content: text.trim() ? `${note} ${text}` : note };
            }
            if (m.gif && typeof m.gif === "object") {
              const title =
                typeof m.gif.title === "string" ? m.gif.title : undefined;
              return { role, content: gifNote(title, text) };
            }
            const count = m.photoCount ?? 0;
            if (count === 0) return { role, content: text };
            if (VISION && role === "user" && m.images?.length) {
              return {
                role,
                content: [
                  { type: "text", text: photoNote(count, text) },
                  ...m.images.map((url) => ({
                    type: "image_url",
                    image_url: { url },
                  })),
                ],
              };
            }
            return { role, content: photoNote(count, text) };
          }),
        ],
        max_tokens: 200,
        // Thinking off keeps replies fast and free of reasoning tokens.
        chat_template_kwargs: { enable_thinking: false },
      }),
    });
  } catch {
    console.error("chat: provider request failed");
    return Response.json({ error: "Reply failed." }, { status: 502 });
  }

  if (!res.ok) {
    console.error(`chat: provider returned ${res.status}`);
    return Response.json({ error: "Reply failed." }, { status: 502 });
  }

  let reply = "";
  try {
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    reply = typeof content === "string" ? closeEmojiTokens(content.trim()) : "";
  } catch {
    // Falls through to the empty-reply error below.
  }
  if (!reply) {
    console.error("chat: provider returned no reply");
    return Response.json({ error: "Reply failed." }, { status: 502 });
  }
  return Response.json({ reply });
}
