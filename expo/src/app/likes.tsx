import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { getLikesReceived, limitPerk, userMessage } from "../api";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { FieldError } from "../components/FieldError";
import { MatchModal } from "../components/MatchModal";
import { PandaRow } from "../components/PandaRow";
import { SettingsScreen } from "../components/SettingsScreen";
import { useMatches } from "../state/matches";
import { useSession } from "../state/session";
import { useSubscription } from "../state/subscription";
import { useWallet } from "../state/wallet";
import type { LikesReceived, Match, Panda } from "../types";

// Pandas that liked you, for Bamboo+ and Premium; liking back matches at once.
export default function LikesScreen() {
  const router = useRouter();
  const { addMatch, matches, blockedPandaIds } = useMatches();
  const { getApiAccessToken } = useSession();
  const { refresh } = useSubscription();
  const [likes, setLikes] = useState<LikesReceived | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState("");
  const [justMatched, setJustMatched] = useState<{
    match: Match;
    panda: Panda;
  } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // A flute starting or running out changes what the api shows, so read it again then too.
  const until = useWallet().wallet?.likesUnlockedUntil ?? null;
  const [expired, setExpired] = useState(0);
  useEffect(() => {
    if (!until) return;
    const wait = new Date(until).getTime() - Date.now() + 500;
    const timer = setTimeout(() => setExpired((n) => n + 1), Math.max(wait, 0));
    return () => clearTimeout(timer);
  }, [until]);

  // A new match or a block changes who is left.
  useEffect(() => {
    let cancelled = false;
    getApiAccessToken()
      .then(getLikesReceived)
      .then((result) => !cancelled && setLikes(result))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [
    matches.length,
    blockedPandaIds.size,
    reloadKey,
    until,
    expired,
    getApiAccessToken,
  ]);

  const likeBack = async (panda: Panda) => {
    setError("");
    try {
      const match = await addMatch(panda.id);
      if (!match) return;
      setJustMatched({ match, panda });
      setModalOpen(true);
    } catch (e) {
      const perk = limitPerk(e);
      if (perk) router.push({ pathname: "/paywall", params: { perk } });
      else setError(userMessage(e, "Could not send your like. Try again."));
    } finally {
      void refresh();
    }
  };

  return (
    <SettingsScreen
      title="Liked you"
      status={failed ? "error" : likes ? "ready" : "loading"}
      onRetry={() => {
        setFailed(false);
        setReloadKey((key) => key + 1);
      }}
    >
      {likes && likes.pandas.length === 0 ? (
        <EmptyState
          emoji="pleading"
          title={likes.count > 0 ? "Upgrade to see who" : "No new likes yet"}
          message={
            likes.count > 0
              ? `${likes.count} pandas liked you. Bamboo+ or a flute from the Shop shows who.`
              : "When someone likes you, they show up here."
          }
          action={
            likes.count > 0
              ? {
                  label: "See plans",
                  onPress: () =>
                    router.push({
                      pathname: "/paywall",
                      params: { perk: "whoLikedYou" },
                    }),
                }
              : undefined
          }
        />
      ) : (
        likes?.pandas.map((panda) => (
          <View key={panda.id} className="gap-2">
            <PandaRow
              // No photo here: Unsplash photos only show with their credit, which the profile page has.
              panda={{ ...panda, photos: [] }}
              onPress={() =>
                router.push({ pathname: "/profile", params: { id: panda.id } })
              }
            />
            <Button
              icon="heart"
              label={`Like ${panda.name} back`}
              onPress={() => void likeBack(panda)}
              className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
            />
          </View>
        ))
      )}
      {error ? <FieldError>{error}</FieldError> : null}
      <MatchModal
        visible={modalOpen}
        panda={justMatched?.panda ?? null}
        superLike={false}
        onClose={() => setModalOpen(false)}
        onSendMessage={() => {
          if (!justMatched) return;
          setModalOpen(false);
          router.push({
            pathname: "/chat/[id]",
            params: { id: justMatched.match.id },
          });
        }}
      />
    </SettingsScreen>
  );
}
