import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { AppModal } from "../../components/AppModal";
import { EmptyState } from "../../components/EmptyState";
import { SwipeDeck } from "../../components/SwipeDeck";
import type { SwipeDirection } from "../../components/SwipeCard";
import { pandas } from "../../data";
import { useMatches } from "../../state/matches";
import type { Match, Panda } from "../../types";
import { useBottomNavHeight } from "../../components/BottomNav";

export default function DiscoverScreen() {
  const router = useRouter();
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const { addMatch, seenPandaIds } = useMatches();
  // Passes last for this session only.
  const [passedIds, setPassedIds] = useState<string[]>([]);
  const [justMatched, setJustMatched] = useState<{
    match: Match;
    panda: Panda;
  } | null>(null);
  // Separate from justMatched so the name stays in the modal while it fades out.
  const [modalOpen, setModalOpen] = useState(false);

  const deck = pandas.filter(
    (p) => !seenPandaIds.has(p.id) && !passedIds.includes(p.id),
  );

  const handleSwiped = (panda: Panda, direction: SwipeDirection) => {
    if (direction === "like") {
      setJustMatched({ match: addMatch(panda.id), panda });
      setModalOpen(true);
    } else {
      setPassedIds((prev) => [...prev, panda.id]);
    }
  };

  return (
    <View className="flex-1 px-6" style={{ paddingBottom: navHeight + 16 }}>
      <View className="mt-3 flex-1">
        {deck.length === 0 ? (
          <EmptyState
            className="flex-1 justify-center p-7"
            emoji="concerned_sad"
            title="No more pandas nearby"
            message="Check back later for new profiles."
            // Matched and unmatched pandas never come back, so only offer this when something was passed.
            action={
              passedIds.length > 0
                ? { label: "Start over", onPress: () => setPassedIds([]) }
                : undefined
            }
          />
        ) : (
          <SwipeDeck pandas={deck} onSwiped={handleSwiped} />
        )}
      </View>
      <AppModal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title="It's a match!"
        primaryAction={{
          label: "Send a message",
          onPress: () => {
            if (!justMatched) return;
            setModalOpen(false);
            router.push({
              pathname: "/chat/[id]",
              params: { id: justMatched.match.id },
            });
          },
        }}
        secondaryAction={{
          label: "Keep swiping",
          onPress: () => setModalOpen(false),
        }}
      >
        <Text className="text-[15px] leading-[22px] text-ink">
          You and {justMatched?.panda.name} like each other.
        </Text>
      </AppModal>
    </View>
  );
}
