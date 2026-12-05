import { getPandaById, isImpostor } from "../../data";
import { closeEmojiTokens, customEmojis } from "../../emojis";
import { interestLabels } from "../../interests";

// Tokens the app renders as custom images, offered to the model.
const EMOJI_TOKENS = Object.keys(customEmojis)
  .map((name) => `:${name}:`)
  .join(" ");

const DEFAULT_URL = "https://ai.paraloncloud.com/v1/chat/completions";
const DEFAULT_MODEL = "qwen3.8-27b";
const MAX_MESSAGES = 20;
const MAX_TEXT = 1000;

type Incoming = { sender: "me" | "panda"; text: string };

function isIncoming(m: unknown): m is Incoming {
  if (typeof m !== "object" || m === null) return false;
  const { sender, text } = m as Record<string, unknown>;
  return (
    (sender === "me" || sender === "panda") &&
    typeof text === "string" &&
    text.trim().length > 0
  );
}

export async function POST(request: Request) {
  const apiKey = process.env.PARALON_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "Chat is not configured." }, { status: 500 });
  }

  let body: { pandaId?: unknown; messages?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const panda =
    typeof body.pandaId === "string" ? getPandaById(body.pandaId) : undefined;
  // Real users are never answered by the model.
  if (!panda || panda.kind !== "ai" || !panda.personality) {
    return Response.json({ error: "Unknown panda." }, { status: 400 });
  }
  // Skips bad entries so one odd message can't block a chat for good.
  const thread = (Array.isArray(body.messages) ? body.messages : [])
    .filter(isIncoming)
    .slice(-MAX_MESSAGES);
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
          ...thread.map((m) => ({
            role: m.sender === "me" ? "user" : "assistant",
            content: m.text.slice(0, MAX_TEXT),
          })),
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
