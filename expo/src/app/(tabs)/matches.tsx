import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { BambooCounter } from "../../components/BambooCounter";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { FieldError } from "../../components/FieldError";
import { LikedYouRow } from "../../components/LikedYouRow";
import { LoadingState } from "../../components/LoadingState";
import { MatchRow } from "../../components/MatchRow";
import { NotesRow } from "../../components/NotesRow";
import { getPandaById } from "../../data";
import { useMatches } from "../../state/matches";
import { useAppTheme } from "../../theme";
import { useBottomNavHeight } from "../../components/BottomNav";
import { useScrollUnderTop } from "../../components/PushedScene";

export default function MatchesScreen() {
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const scrollTop = useScrollUnderTop();
  const { matches, status, reload, safetyError, dismissSafetyError } =
    useMatches();
  const { colors } = useAppTheme();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q
    ? matches.filter((m) =>
        getPandaById(m.pandaId)?.name.toLowerCase().includes(q),
      )
    : matches;
  return (
    <ScrollView
      {...scrollTop.scrollProps}
      className="flex-1 px-[18px]"
      contentContainerStyle={{
        paddingTop: scrollTop.pad(),
        paddingBottom: navHeight + 24,
      }}
    >
      {/* Instagram-style: search on top, then the notes row right under it. */}
      <View className="mt-3 flex-row items-center gap-3">
        <BambooCounter />
        <View className="h-11 flex-1 flex-row items-center gap-2 rounded-full border border-border-strong bg-card px-4">
          <MaterialCommunityIcons
            name="magnify"
            size={20}
            color={colors.muted}
          />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Search matches"
            autoCorrect={false}
            returnKeyType="search"
            className="flex-1 py-2 text-button text-ink"
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={10}
              onPress={() => setQuery("")}
              className="active:opacity-80"
            >
              <MaterialCommunityIcons
                name="close-circle"
                size={18}
                color={colors.muted}
              />
            </Pressable>
          ) : null}
        </View>
      </View>
      {q ? null : (
        <View className="mb-4 mt-2">
          <NotesRow />
        </View>
      )}
      {q ? <View className="h-4" /> : null}

      {q ? null : <LikedYouRow />}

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
      ) : shown.length === 0 ? (
        <Text className="py-6 text-center text-body text-muted">
          No matches named “{query.trim()}”
        </Text>
      ) : (
        <View className="gap-3">
          {shown.map((match) => (
            <MatchRow key={match.id} match={match} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}
