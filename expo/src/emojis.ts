// Add a PNG to assets/emojis/ and one line here (Metro needs static requires).
export const customEmojis = {
  smiley: require("../../assets/emojis/smiley.png"),
} as const;

export type EmojiName = keyof typeof customEmojis;

export type TextPart =
  { type: "text"; value: string } | { type: "emoji"; name: EmojiName };

export function isEmojiName(name: string): name is EmojiName {
  return Object.prototype.hasOwnProperty.call(customEmojis, name);
}

// Messages store emojis as ":name:" tokens; unknown tokens stay as plain text.
export function splitEmojiTokens(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  const re = /:([a-z0-9_]+):/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (!isEmojiName(m[1])) {
      // Retry from the closing colon so ":p:smiley:" still finds ":smiley:".
      re.lastIndex = m.index + 1;
      continue;
    }
    if (m.index > last)
      parts.push({ type: "text", value: text.slice(last, m.index) });
    parts.push({ type: "emoji", name: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts;
}
