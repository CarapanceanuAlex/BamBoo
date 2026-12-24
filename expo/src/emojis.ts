// Add a PNG to assets/emojis/ and one line here (Metro needs static requires).
export const customEmojis = {
  angry: require("../../assets/emojis/angry.png"),
  awkward: require("../../assets/emojis/awkward.png"),
  awkward_smile: require("../../assets/emojis/awkward_smile.png"),
  bleh: require("../../assets/emojis/bleh.png"),
  concerned_sad: require("../../assets/emojis/concerned_sad.png"),
  confused: require("../../assets/emojis/confused.png"),
  cry_laugh: require("../../assets/emojis/cry_laugh.png"),
  crying: require("../../assets/emojis/crying.png"),
  drool: require("../../assets/emojis/drool.png"),
  expressionless: require("../../assets/emojis/expressionless.png"),
  giga_sad: require("../../assets/emojis/giga_sad.png"),
  happy: require("../../assets/emojis/happy.png"),
  inlove: require("../../assets/emojis/inlove.png"),
  kissy: require("../../assets/emojis/kissy.png"),
  kissy_with_love: require("../../assets/emojis/kissy_with_love.png"),
  neutral: require("../../assets/emojis/neutral.png"),
  pleading: require("../../assets/emojis/pleading.png"),
  sad: require("../../assets/emojis/sad.png"),
  scared_surprised: require("../../assets/emojis/scared_surprised.png"),
  slight_smile: require("../../assets/emojis/slight_smile.png"),
  surprised: require("../../assets/emojis/surprised.png"),
} as const;

export type EmojiName = keyof typeof customEmojis;

// A TextInput can't show images, so the composer types each custom emoji as its closest Unicode
// emoji; standInsToTokens turns them back into ":name:" tokens on send. Keep them unique.
export const emojiStandIns: Record<EmojiName, string> = {
  angry: "😠",
  awkward: "😬",
  awkward_smile: "😅",
  bleh: "😛",
  concerned_sad: "😟",
  confused: "😕",
  cry_laugh: "😂",
  crying: "😭",
  drool: "🤤",
  expressionless: "😑",
  giga_sad: "😞",
  happy: "😄",
  inlove: "😍",
  kissy: "😗",
  kissy_with_love: "😘",
  neutral: "😐",
  pleading: "🥺",
  sad: "🙁",
  scared_surprised: "😱",
  slight_smile: "🙂",
  surprised: "😮",
};

// Skips a stand-in joined to another emoji (face exhaling is "surprised" + joiner + puff), and
// takes along the "show as emoji" selector some keyboards add. Hermes has no Intl.Segmenter, and
// older Safari no lookbehind, so a leading joiner is matched and the text then left alone.
const standInPatterns = (Object.keys(emojiStandIns) as EmojiName[]).map(
  (name) => ({
    name,
    pattern: new RegExp(
      `\\u200D?${emojiStandIns[name]}(?!\\uFE0F?\\u200D)\\uFE0F?`,
      "gu",
    ),
  }),
);

export function standInsToTokens(text: string): string {
  return standInPatterns.reduce(
    (out, { name, pattern }) =>
      out.replace(pattern, (match) =>
        match.startsWith("\u200D") ? match : `:${name}:`,
      ),
    text,
  );
}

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
      // Retry from the closing colon so ":p:inlove:" still finds ":inlove:".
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

// :name: tokens read as "name emoji", the same label the inline images carry.
export const spokenText = (text: string) =>
  splitEmojiTokens(text)
    .map((part) =>
      part.type === "emoji" ? ` ${part.name} emoji ` : part.value,
    )
    .join("")
    .replace(/\s+/g, " ")
    .trim();
