import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";

import { decorativeA11y, InkSeal } from "../../components/Decor";
import { EmptyState } from "../../components/EmptyState";
import { MatchRow } from "../../components/MatchRow";
import { useMatches } from "../../state/matches";
import { useBottomNavHeight } from "../../components/BottomNav";

export default function MatchesScreen() {
  const router = useRouter();
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const { matches } = useMatches();
  return (
    <ScrollView
      className="flex-1 px-[18px]"
      contentContainerStyle={{ paddingBottom: navHeight + 24 }}
    >
      <View className="mt-3 h-11 flex-row items-center justify-center gap-3">
        <InkSeal glyph="囍" />
        <Text
          accessibilityRole="header"
          className="shrink text-center text-[29px] font-extrabold text-ink"
        >
          Your Matches
        </Text>
        <InkSeal glyph="囍" />
      </View>
      <Text className="mb-7 mt-2 text-center text-[13px] text-muted">
        Tap a match to start chatting.
      </Text>
      <View className="mb-5 flex-row items-center gap-3" {...decorativeA11y}>
        <View className="h-px flex-1 bg-primary opacity-40" />
        <Text className="text-[14px] text-primary">福</Text>
        <View className="h-px flex-1 bg-primary opacity-40" />
      </View>

      {matches.length === 0 ? (
        <EmptyState
          className="rounded-[7px] p-[30px]"
          title="No matches yet"
          message="Matches will appear here once profiles are available."
        />
      ) : (
        <View className="gap-3">
          {matches.map((match) => (
            <MatchRow key={match.id} match={match} />
          ))}
        </View>
      )}

      {/* Not Link asChild: on web NativeWind turns active: classes into a style array, which Link rejects. */}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Back to Discover"
        className="mt-[9px] min-h-[44px] items-center justify-center active:opacity-80"
        onPress={() => router.navigate("/discover")}
      >
        <Text className="text-center text-[15px] font-bold text-primary">
          Back to Discover
        </Text>
      </Pressable>
    </ScrollView>
  );
}
