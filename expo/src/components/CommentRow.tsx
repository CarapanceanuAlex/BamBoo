import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { getPandaById } from "../data";
import { spokenText } from "../emojis";
import { giftAmount } from "../gifts";
import { isOwnAuthor } from "../moodPosts";
import { authorName } from "../moodThreads";
import { useMatches } from "../state/matches";
import { isLocalComment } from "../state/mood";
import { useSession } from "../state/session";
import { timeAgoLabel } from "../time";
import { useAppTheme } from "../theme";
import type { MoodComment } from "../types";
import { EmojiText } from "./EmojiText";
import { GifImage } from "./GifImage";
import { GiftCard } from "./GiftCard";
import { LikeHeart } from "./LikeHeart";
import { PandaAvatar } from "./PandaAvatar";

// One Instagram-style comment: avatar, name and time, text and/or a GIF and/or a gift, Reply under it, a heart with its
// count on the right. A reply (`isReply`) is indented, smaller, and says who it answers; that name opens the profile.
// Screen readers get the header, the text and the GIF as separate stops; the profile link, the gift card, Reply and the heart stay reachable.
export function CommentRow({
  comment,
  onLike,
  onReply,
  onOpenProfile,
  isReply = false,
}: {
  comment: MoodComment;
  onLike: () => void;
  // Missing = no Reply link (a comment still being sent).
  onReply?: () => void;
  onOpenProfile?: (pandaId: string) => void;
  isReply?: boolean;
}) {
  const { colors, ui } = useAppTheme();
  const { user } = useSession();
  const { blockedPandaIds } = useMatches();
  const mine = isOwnAuthor(comment.authorId);
  const panda = mine ? undefined : getPandaById(comment.authorId);
  const author = mine
    ? {
        name: user?.profile?.name ?? "You",
        photos: user?.profile?.photos ?? [],
      }
    : panda;
  if (!author) return null;
  const name = authorName(comment.authorId, true);
  const targetId =
    comment.replyToAuthorId && !blockedPandaIds.has(comment.replyToAuthorId)
      ? comment.replyToAuthorId
      : undefined;
  const targetName = targetId ? authorName(targetId) : null;
  const gif = comment.gif;
  const time = timeAgoLabel(comment.createdAt);
  return (
    <View
      className={`flex-row items-start gap-3 py-2 ${isReply ? "ml-12" : ""}`}
    >
      <PandaAvatar panda={author} size={isReply ? 28 : 36} />
      <View className="flex-1">
        {/* Not one big group: the profile link and the gift card must stay reachable for screen readers. */}
        <View className="gap-1">
          <View
            accessible
            accessibilityLabel={`${name}, ${time}`}
            className="flex-row items-baseline gap-2"
          >
            <Text className="shrink text-body font-extrabold text-ink">
              {name}
            </Text>
            <Text className="text-meta text-muted">{time}</Text>
          </View>
          {isReply && targetName ? (
            <View className="flex-row items-center gap-1">
              <MaterialCommunityIcons
                name="subdirectory-arrow-right"
                size={ui(14)}
                color={colors.muted}
              />
              <Text className="text-meta text-muted">replying to </Text>
              {targetId && !isOwnAuthor(targetId) && onOpenProfile ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Open ${targetName}'s profile`}
                  hitSlop={8}
                  onPress={() => onOpenProfile(targetId)}
                  className="active:opacity-80"
                >
                  <Text className="text-meta font-bold text-primary">
                    {targetName}
                  </Text>
                </Pressable>
              ) : (
                <Text className="text-meta font-bold text-muted">
                  {targetName}
                </Text>
              )}
            </View>
          ) : null}
          {comment.text ? (
            <View accessible accessibilityLabel={spokenText(comment.text)}>
              <EmojiText
                text={comment.text}
                fontSize={16}
                className="text-body leading-body text-ink"
              />
            </View>
          ) : null}
          {comment.gift ? (
            <GiftCard
              compact
              gift={comment.gift}
              text={giftAmount(comment.gift)}
            />
          ) : null}
          {gif ? (
            <View className="mt-1">
              <GifImage gif={gif} accessibilityLabel="GIF" />
            </View>
          ) : null}
        </View>
        {onReply ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Reply to ${authorName(comment.authorId)}`}
            hitSlop={8}
            onPress={onReply}
            className="min-h-9 justify-center self-start active:opacity-80"
          >
            <Text className="text-meta font-bold text-muted">Reply</Text>
          </Pressable>
        ) : null}
      </View>
      <View className="min-w-8 items-center">
        <LikeHeart
          liked={comment.likedByMe}
          onToggle={onLike}
          subject="comment"
          size={20}
          // A comment still being sent has no id on the server yet.
          disabled={isLocalComment(comment)}
        />
        <Text className="text-meta text-muted">{comment.likeCount}</Text>
      </View>
    </View>
  );
}
