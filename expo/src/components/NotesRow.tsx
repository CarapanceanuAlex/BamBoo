import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";

import { getPandaById } from "../data";
import { useMatches } from "../state/matches";
import { useMyStatus } from "../state/status";
import { useAppTheme } from "../theme";
import { EmojiText } from "./EmojiText";
import { PandaAvatar } from "./PandaAvatar";

const AVATAR = 64;
// Room for a 3-line bubble plus its tail; shorter bubbles sit at the bottom so every avatar lines up.
const BUBBLE_AREA = 70;

function Bubble({ text, muted }: { text: string; muted?: boolean }) {
  return (
    <View className="items-center justify-end" style={{ height: BUBBLE_AREA }}>
      <View className="max-w-[100px] rounded-2xl border border-border bg-card px-2 py-[5px]">
        <EmojiText
          text={text}
          numberOfLines={3}
          className={`text-center text-[12px] leading-[15px] ${muted ? "text-muted" : "text-ink"}`}
        />
      </View>
      {/* Tail: a small rotated square under the bubble, overlapping its bottom border. */}
      <View className="-mt-[5px] h-[9px] w-[9px] rotate-45 border-b border-r border-border bg-card" />
    </View>
  );
}

// Instagram-Notes-style row: your note first, then matches that have a status.
export function NotesRow() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { matches } = useMatches();
  const { myStatus } = useMyStatus();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-3 pt-1"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          myStatus ? `Your note: ${myStatus.text}. Edit` : "Add your note"
        }
        className="w-[104px] items-center active:opacity-80"
        onPress={() => router.navigate("/account")}
      >
        <Bubble text={myStatus?.text ?? "+ Your note"} muted={!myStatus} />
        <View
          className="items-center justify-center rounded-full bg-secondary"
          style={{ width: AVATAR, height: AVATAR }}
        >
          <MaterialCommunityIcons
            name="account"
            size={36}
            color={colors.primary}
          />
        </View>
        <Text className="mt-1 text-[12px] text-muted">You</Text>
      </Pressable>
      {matches.map((match) => {
        const panda = getPandaById(match.pandaId);
        if (!panda?.status) return null;
        return (
          <Pressable
            key={match.id}
            accessibilityRole="button"
            accessibilityLabel={`${panda.name}'s note: ${panda.status.text}. Open chat`}
            className="w-[104px] items-center active:opacity-80"
            onPress={() =>
              router.push({ pathname: "/chat/[id]", params: { id: match.id } })
            }
          >
            <Bubble text={panda.status.text} />
            <PandaAvatar panda={panda} size={AVATAR} />
            <Text numberOfLines={1} className="mt-1 text-[12px] text-muted">
              {panda.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
