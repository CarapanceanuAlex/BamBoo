import type { Message } from "../types";

// Calls the server route src/app/api/chat+api.ts; the API key never reaches the client.
export async function fetchPandaReply(
  pandaId: string,
  messages: Message[],
): Promise<string> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pandaId,
      messages: messages.map((m) => ({
        sender: m.sender === "me" ? "me" : "panda",
        text: m.text,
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
