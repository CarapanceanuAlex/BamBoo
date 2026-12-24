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

const isStoredBy = (time: string) => (m: Message) =>
  m.status === "sent" && Date.parse(m.sentAt) <= Date.parse(time);

// Adds a stored message in time order, before the unsent ones: a bot reply can arrive ahead of the
// answer to a message that was stored before it.
export function withStored(thread: Message[], stored: Message): Message[] {
  const next = thread.filter((m) => m.id !== stored.id);
  const after = next.map(isStoredBy(stored.sentAt)).lastIndexOf(true) + 1;
  next.splice(after, 0, stored);
  return next;
}

// Two quick messages get two replies, in either order, and a retried request can hand back a reply
// the thread already has. A reply means the panda read everything sent before it.
export function withReply(thread: Message[], reply: Message): Message[] {
  if (thread.some((m) => m.id === reply.id)) return thread;
  const isBefore = isStoredBy(reply.sentAt);
  return withStored(
    thread.map((m) =>
      m.sender === "me" && !m.read && isBefore(m) ? { ...m, read: true } : m,
    ),
    reply,
  );
}

// Whether the match preview should show this message; one still sending is newer.
export const isNewest = (thread: Message[], message: Message): boolean =>
  thread.filter((m) => m.status !== "failed").at(-1)?.id === message.id;
