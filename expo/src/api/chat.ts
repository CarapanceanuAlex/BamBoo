import {
  base64Bytes,
  MAX_CHAT_HISTORY,
  MAX_CHAT_PHOTOS,
  MAX_TOTAL_IMAGE_BYTES,
} from "../chatPhotos";
import type { Message } from "../types";

// Only the newest photo message goes up as images (the model's context and the payload stay small); older ones are counted.
function imagesFor(messages: Message[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const latest = [...messages].reverse().find((m) => m.photos?.length);
  if (!latest?.photos) return out;
  let total = 0;
  const urls: string[] = [];
  for (const photo of latest.photos.slice(0, MAX_CHAT_PHOTOS)) {
    const bytes = photo.dataUrl
      ? base64Bytes(photo.dataUrl.slice(photo.dataUrl.indexOf(",") + 1))
      : 0;
    if (!photo.dataUrl || total + bytes > MAX_TOTAL_IMAGE_BYTES) continue;
    total += bytes;
    urls.push(photo.dataUrl);
  }
  if (urls.length) out.set(latest.id, urls);
  return out;
}

// Calls the server route src/app/api/chat+api.ts; the API key never reaches the client.
export async function fetchPandaReply(
  pandaId: string,
  messages: Message[],
): Promise<string> {
  // The server keeps only these; a whole long chat would trip its size limit (413) for good.
  const recent = messages.slice(-MAX_CHAT_HISTORY);
  const images = imagesFor(recent);
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pandaId,
      messages: recent.map((m) => ({
        sender: m.sender === "me" ? "me" : "panda",
        text: m.text,
        ...(m.photos?.length ? { photoCount: m.photos.length } : {}),
        ...(m.gift ? { gift: m.gift } : {}),
        // Only the title goes up: the model never gets the image.
        ...(m.gif ? { gif: { title: m.gif.title } } : {}),
        ...(images.has(m.id) ? { images: images.get(m.id) } : {}),
      })),
    }),
  });
  if (!res.ok) throw new Error(`Chat request failed (${res.status})`);
  const data = (await res.json()) as { reply?: unknown };
  if (typeof data.reply !== "string" || !data.reply) {
    throw new Error("Chat reply missing");
  }
  return data.reply;
}
