import type { Match, Message } from "./types";

// Matches that are new on the server or whose last message moved: only their chats are fetched again.
export function changedMatches(known: Match[], server: Match[]): Match[] {
  const byId = new Map(known.map((m) => [m.id, m]));
  return server.filter(
    (m) => !byId.has(m.id) || byId.get(m.id)?.lastMessageAt !== m.lastMessageAt,
  );
}

// The server's thread plus this device's messages still sending or waiting for a retry.
export function withLocalMessages(
  saved: Message[],
  local: Message[],
): Message[] {
  return [
    ...saved,
    ...local.filter(
      (m) => m.status !== "sent" && !saved.some((s) => s.id === m.id),
    ),
  ];
}
