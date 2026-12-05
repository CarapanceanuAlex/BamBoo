import { useRouter } from "expo-router";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";

import { getPandaById } from "../data";
import { useMatches } from "../state/matches";
import { useSession } from "../state/session";
import { useMyStatus } from "../state/status";
import { TierBadge } from "./Decor";
import { EmojiText } from "./EmojiText";
import { PandaAvatar } from "./PandaAvatar";
import { NoTabSwipe } from "./TabSwipe";

const AVATAR = 64;
// Instagram-style: the bubble sits on the avatar's top edge, so the row only reserves room for the part
// above it (a 2-line bubble), not a tall empty area above every avatar.
const OVERLAP = 14;
const ABOVE = 28;

function Bubble({ text, muted }: { text: string; muted?: boolean }) {
  return (
    <View
      className="absolute left-0 right-0 z-[1] items-center"
      style={{ bottom: -OVERLAP }}
    >
      <View className="max-w-[100px] rounded-2xl border border-border bg-card px-2 py-1">
        <EmojiText
          text={text}
          numberOfLines={2}
          fontSize={12}
          className={`text-center text-meta leading-meta ${muted ? "text-muted" : "text-ink"}`}
        />
      </View>
    </View>
  );
}

// The avatar with its note bubble pinned to its top edge.
function AvatarWithNote({
  children,
  note,
  muted,
}: {
  children: React.ReactNode;
  note: string;
  muted?: boolean;
}) {
  return (
    <View style={{ paddingTop: ABOVE }}>
      <View>
        {children}
        <View
          className="absolute left-[-20px] right-[-20px]"
          // A zero-height anchor on the avatar's top edge; the bubble grows upward from OVERLAP below it.
          style={{ top: 0, height: 0 }}
        >
          <Bubble text={note} muted={muted} />
        </View>
      </View>
    </View>
  );
}

// Instagram-Notes-style row: your note first, then matches that have a status.
export function NotesRow() {
  const router = useRouter();
  const { user } = useSession();
  const { matches } = useMatches();
  const { myStatus } = useMyStatus();

  return (
    <NoTabSwipe>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        // Web: keep the touch from the page's ScrollView (react-native-web "doesn't take rejection well" warning).
        onTouchStart={(e) => {
          if (Platform.OS === "web") e.stopPropagation();
        }}
        contentContainerClassName="gap-3"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            myStatus ? `Your note: ${myStatus.text}. Edit` : "Add your note"
          }
          className="w-[104px] items-center active:opacity-80"
          onPress={() => router.navigate("/account")}
        >
          <AvatarWithNote
            note={myStatus?.text ?? "+ Your note"}
            muted={!myStatus}
          >
            <PandaAvatar
              panda={user?.profile ?? { name: "You", photos: [] }}
              size={AVATAR}
            />
          </AvatarWithNote>
          <Text className="mt-1 text-meta text-muted">You</Text>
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
                router.push({
                  pathname: "/chat/[id]",
                  params: { id: match.id },
                })
              }
            >
              <AvatarWithNote note={panda.status.text}>
                <PandaAvatar panda={panda} size={AVATAR} />
              </AvatarWithNote>
              <View className="mt-1 max-w-full flex-row items-center gap-1">
                <Text numberOfLines={1} className="shrink text-meta text-muted">
                  {panda.name}
                </Text>
                <TierBadge tier={panda.tier} size="sm" />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </NoTabSwipe>
  );
}
