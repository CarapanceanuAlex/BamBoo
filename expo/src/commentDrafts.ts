import type { Gif } from "./gifsKlipy";
import type { Gift, MoodComment } from "./types";

// What the comment box holds; `text` is as typed, with emoji stand-ins.
export type CommentDraft = {
  text: string;
  gif: Gif | null;
  gift: Gift | null;
  // The comment or reply the user tapped Reply on.
  replyingTo: MoodComment | null;
};

// A send that was taken back; a retry reuses its clientId.
export type FailedComment = {
  draft: CommentDraft;
  clientId: string;
  message: string;
};

// The failed gift may have been charged, so any gift sent next is a retry: the server then answers with the first
// comment instead of charging again. Without a gift only the same comment is one.
export function isRetry(failed: CommentDraft, next: CommentDraft): boolean {
  if (failed.gift || next.gift) return !!failed.gift && !!next.gift;
  return (
    failed.text.trim() === next.text.trim() &&
    failed.gif?.id === next.gif?.id &&
    failed.replyingTo?.id === next.replyingTo?.id
  );
}
