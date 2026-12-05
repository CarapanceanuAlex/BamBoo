import { Pressable, ScrollView, View } from "react-native";

import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { FieldError } from "../../components/FieldError";
import { LoadingState } from "../../components/LoadingState";
import { MatchRow } from "../../components/MatchRow";
import { NotesRow } from "../../components/NotesRow";
import { useMatches } from "../../state/matches";
import { useBottomNavHeight } from "../../components/BottomNav";

export default function MatchesScreen() {
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const { matches, status, reload, safetyError, dismissSafetyError } =
    useMatches();
  return (
    <ScrollView
      className="flex-1 px-[18px]"
      contentContainerStyle={{ paddingBottom: navHeight + 24 }}
    >
      <View className="mb-5 mt-3">
        <NotesRow />
      </View>

      {safetyError ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss error"
          onPress={dismissSafetyError}
          className="mb-3 items-center"
        >
          <FieldError>{safetyError}</FieldError>
        </Pressable>
      ) : null}

      {status === "loading" ? (
        <LoadingState className="items-center justify-center p-7" />
      ) : status === "error" ? (
        <ErrorState message="Matches could not be loaded." onRetry={reload} />
      ) : matches.length === 0 ? (
        <EmptyState
          emoji="pleading"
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
    </ScrollView>
  );
}
