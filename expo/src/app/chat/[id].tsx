import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChatComposer } from "../../components/ChatComposer";
import { ChatHeader } from "../../components/ChatHeader";
import { ChatOptionsModal } from "../../components/ChatOptionsModal";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { MessageBubble } from "../../components/MessageBubble";
import { getMessagesForMatch, getPandaById } from "../../data";
import { useMatches } from "../../state/matches";
import type { Message } from "../../types";

export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  // Params can arrive as string[] or be missing; normalise to one string.
  const chatId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { getMatch, removeMatch } = useMatches();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  const match = chatId ? getMatch(chatId) : undefined;
  const panda = match ? getPandaById(match.pandaId) : undefined;
  const name = panda?.name ?? "this panda";
  // Seeded from mock data; the backend will own this later.
  const [messages, setMessages] = useState<Message[]>(() =>
    match ? getMessagesForMatch(match.id) : [],
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // KeyboardAvoidingView already lifts the composer above the keyboard, so the
  // home-indicator inset must go while the keyboard covers it.
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(
      ios ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardVisible(true),
    );
    const hide = Keyboard.addListener(
      ios ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const bottomInset = keyboardVisible ? 0 : insets.bottom;

  // Unmatch removes the match only after this screen is gone, so it never flashes "Chat not found".
  const pendingUnmatchId = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (pendingUnmatchId.current) removeMatch(pendingUnmatchId.current);
    },
    [removeMatch],
  );

  // Deep links have no history, so fall back to the matches tab.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/matches");

  const send = (text: string) => {
    if (!match) return;
    const now = new Date().toISOString();
    setMessages((prev) => [
      ...prev,
      {
        id: `local-${now}-${prev.length}`,
        matchId: match.id,
        sender: "me",
        text,
        sentAt: now,
        read: false,
      },
    ]);
  };

  const lastMineId = [...messages].reverse().find((m) => m.sender === "me")?.id;

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View
        className="flex-1"
        style={{ paddingBottom: match ? 0 : bottomInset }}
      >
        {/* Dims the backdrop so messages sit on a calmer surface. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute inset-0 bg-background opacity-75"
        />
        <View className="px-[18px]">
          <ChatHeader
            name={panda?.name}
            onBack={goBack}
            onMore={match ? () => setMenuOpen(true) : undefined}
          />
        </View>
        {!match ? (
          <ErrorState
            className="mx-[18px] flex-1 justify-center rounded-lg p-7"
            title="Chat not found"
            message="This conversation does not exist or was removed."
            action={{ label: "Back to Matches", onPress: goBack }}
          />
        ) : (
          <>
            {messages.length === 0 ? (
              <EmptyState
                className="mx-[18px] flex-1 justify-center rounded-lg p-7"
                title="No messages yet"
                message={`Your conversation with ${name} will appear here.`}
              />
            ) : (
              <ScrollView
                ref={scrollRef}
                className="flex-1"
                contentContainerClassName="gap-2 px-[18px] py-2"
                onContentSizeChange={() =>
                  scrollRef.current?.scrollToEnd({ animated: true })
                }
              >
                <Text className="mb-2 text-center text-[13px] text-muted">
                  You matched with {name} on{" "}
                  {new Date(match.matchedAt).toLocaleDateString()}
                </Text>
                {messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    pandaInitial={name.charAt(0)}
                    showStatus={message.id === lastMineId}
                  />
                ))}
              </ScrollView>
            )}
            <ChatComposer onSend={send} bottomInset={bottomInset} />
            <ChatOptionsModal
              visible={menuOpen}
              name={name}
              onClose={() => setMenuOpen(false)}
              onViewProfile={() => {
                setMenuOpen(false);
                if (panda) {
                  router.push({
                    pathname: "/profile",
                    params: { id: panda.id },
                  });
                }
              }}
              onUnmatch={() => {
                // Local store only for now; the backend will own unmatching later.
                setMenuOpen(false);
                pendingUnmatchId.current = match.id;
                goBack();
              }}
            />
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
