import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { getPandaById } from "../data";
import { customEmojis, splitEmojiTokens } from "../emojis";
import { useAppTheme } from "../theme";
import type { Match } from "../types";
import { Card } from "./Card";
import { decorativeA11y, TierBadge } from "./Decor";
import { PandaAvatar } from "./PandaAvatar";

export function MatchRow({ match }: { match: Match }) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const panda = getPandaById(match.pandaId) ?? {
    name: "Unknown panda",
    photos: [],
  };
  const name = panda.name;
  return (
    // Not Link asChild: on web NativeWind turns active: classes into a style array, which Link rejects.
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        match.unreadCount > 0
          ? `Chat with ${name}, ${match.unreadCount} unread`
          : `Chat with ${name}`
      }
      className="active:opacity-80"
      // Push (not replace) so back returns to Matches.
      onPress={() =>
        router.push({ pathname: "/chat/[id]", params: { id: match.id } })
      }
    >
      <Card className="flex-row items-center gap-3 rounded-[7px] p-3">
        <PandaAvatar panda={panda} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-1">
            <Text
              numberOfLines={1}
              className="shrink text-button font-extrabold text-ink"
            >
              {name}
            </Text>
            <TierBadge
              tier={"tier" in panda ? panda.tier : undefined}
              size="sm"
            />
            {match.superLike ? (
              <MaterialCommunityIcons
                accessibilityLabel="Super-liked"
                name="star"
                size={16}
                color={colors.accent}
              />
            ) : null}
          </View>
          <Text numberOfLines={1} className="text-caption text-muted">
            {match.lastMessage
              ? splitEmojiTokens(match.lastMessage).map((part, i) =>
                  part.type === "emoji" ? (
                    <Image
                      key={i}
                      accessibilityLabel={`${part.name} emoji`}
                      source={customEmojis[part.name]}
                      style={{ width: 16, height: 16 }}
                    />
                  ) : (
                    part.value
                  ),
                )
              : "Say hello!"}
          </Text>
        </View>
        {match.unreadCount > 0 ? (
          <View
            {...decorativeA11y}
            className="min-w-[22px] items-center rounded-full bg-primary px-1.5 py-[2px]"
          >
            <Text className="text-meta font-bold text-on-primary">
              {match.unreadCount}
            </Text>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}
