import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { fetchGifs } from "../api/gifs";
import type { Gif } from "../gifsKlipy";
import { useSession } from "../state/session";
import { useAppTheme } from "../theme";
import { LoadingState } from "./LoadingState";
import { ErrorState } from "./ErrorState";
import { EmptyState } from "./EmptyState";

const SEARCH_DELAY_MS = 400;

// Panel above a composer (chat or comments): search box and a grid of GIFs from Klipy (trending while the box is empty). Tap one to pick it.
// Klipy asks for "Search KLIPY" as the search placeholder; "Powered by KLIPY" sits under the grid.
export function GifPicker({
  onPick,
  onClose,
}: {
  onPick: (gif: Gif) => void;
  onClose: () => void;
}) {
  const { colors, ui } = useAppTheme();
  const { getApiAccessToken } = useSession();
  const [query, setQuery] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [focused, setFocused] = useState(false);
  // The answer for one search; an older search's answer is ignored, so a stale one reads as "loading".
  const key = `${retryKey}:${query}`;
  const [result, setResult] = useState<{
    key: string;
    gifs: Gif[] | null;
  } | null>(null);
  const current = result?.key === key ? result : null;
  const gifs = current?.gifs ?? null;
  const failed = current !== null && current.gifs === null;

  // Waits for a pause in typing, and drops an answer that a newer search has replaced.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        getApiAccessToken()
          .then((token) => fetchGifs(query, token, controller.signal))
          .then((list) => setResult({ key, gifs: list }))
          .catch(
            () => !controller.signal.aborted && setResult({ key, gifs: null }),
          );
      },
      query ? SEARCH_DELAY_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, query, getApiAccessToken]);

  return (
    <View
      className="border-t-2 border-primary bg-card"
      style={{ height: ui(320) }}
    >
      <View className="flex-row items-center gap-2 px-4 pt-3">
        <View
          className={`h-11 flex-1 flex-row items-center gap-2 rounded-full border-2 bg-card px-3 ${focused ? "border-primary" : "border-border-strong"}`}
        >
          <MaterialCommunityIcons
            name="magnify"
            size={ui(20)}
            color={colors.muted}
          />
          <TextInput
            accessibilityLabel="Search GIFs"
            placeholder="Search KLIPY"
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoCorrect={false}
            maxLength={100}
            className="flex-1 text-body text-ink"
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close GIF picker"
          onPress={onClose}
          className="h-11 w-11 items-center justify-center active:opacity-80"
        >
          <MaterialCommunityIcons
            name="close"
            size={ui(24)}
            color={colors.primary}
          />
        </Pressable>
      </View>
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-3 py-2"
        keyboardShouldPersistTaps="handled"
      >
        {failed ? (
          <ErrorState
            className="p-3"
            message="GIFs could not be loaded."
            onRetry={() => setRetryKey((n) => n + 1)}
          />
        ) : gifs === null ? (
          <LoadingState className="items-center justify-center p-6" />
        ) : gifs.length === 0 ? (
          <EmptyState
            className="p-3"
            emoji="confused"
            title="No GIFs found"
            message="Try another word."
          />
        ) : (
          <View className="flex-row flex-wrap">
            {gifs.map((gif, i) => (
              <Pressable
                key={gif.id}
                accessibilityRole="button"
                accessibilityLabel={`Pick GIF: ${gif.title || `GIF ${i + 1} of ${gifs.length}`}`}
                onPress={() => onPick(gif)}
                className="w-1/3 p-1 active:opacity-80"
              >
                <Image
                  source={{ uri: gif.previewUrl }}
                  resizeMode="cover"
                  className="bg-secondary"
                  style={{ width: "100%", aspectRatio: 1, borderRadius: ui(6) }}
                />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
      <Text className="pb-1 text-center text-meta text-muted">
        Powered by KLIPY
      </Text>
    </View>
  );
}
