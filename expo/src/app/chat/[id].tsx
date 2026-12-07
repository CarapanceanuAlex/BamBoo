import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChatComposer } from "../../components/ChatComposer";
import { ChatHeader } from "../../components/ChatHeader";
import { ChatOptionsModal } from "../../components/ChatOptionsModal";
import { ErrorState } from "../../components/ErrorState";
import { LoadingState } from "../../components/LoadingState";
import { MessageBubble } from "../../components/MessageBubble";
import { PandaAvatar } from "../../components/PandaAvatar";
import { TypingBubble } from "../../components/TypingBubble";
import { getPandaById } from "../../data";
import { useMatches } from "../../state/matches";
import type { Gift, MessageExtras } from "../../types";

export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  // Params can arrive as string[] or be missing; normalise to one string.
  const chatId = Array.isArray(params.id) ? params.id[0] : params.id;
  const {
    status: matchesStatus,
    reload,
    getMatch,
    removeMatch,
    blockPanda,
    getMessages,
    sendMessage,
    retryMessage,
    typingMatchIds,
    replyFailed,
    retryReply,
    setOpenChat,
    clearOpenChat,
  } = useMatches();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  const liveMatch = chatId ? getMatch(chatId) : undefined;
  // Blocking from the profile on top removes the match while this screen is still mounted underneath.
  const [lastMatch, setLastMatch] = useState(liveMatch);
  if (liveMatch && liveMatch !== lastMatch) setLastMatch(liveMatch);
  const focused = useIsFocused();
  const match = liveMatch ?? (focused ? undefined : lastMatch);
  const panda = match ? getPandaById(match.pandaId) : undefined;
  const name = panda?.name ?? "this panda";
  const messages = match ? getMessages(match.id) : [];
  const typing = match ? typingMatchIds.has(match.id) : false;
  const failed = match ? replyFailed(match.id) : false;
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

  // While this chat is focused, replies count as read; leaving (or pushing Profile) stops that.
  const matchId = match?.id;
  useEffect(() => {
    if (!focused || !matchId) return;
    setOpenChat(matchId);
    return () => clearOpenChat(matchId);
  }, [focused, matchId, setOpenChat, clearOpenChat]);

  // Unmatch and block remove the match only after this screen is gone, so it never flashes "Chat not found".
  const pendingRemoval = useRef<(() => void) | null>(null);
  useEffect(() => () => pendingRemoval.current?.(), []);

  // Deep links have no history, so fall back to the matches tab.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/matches");

  const send = (text: string, extras?: MessageExtras) => {
    if (match) sendMessage(match.id, text, extras);
  };
  const sendGift = (gift: Gift) => send("", { gift });

  const pandaForAvatar = panda ?? { name, photos: [] };
  const status = typing ? (
    <TypingBubble panda={pandaForAvatar} />
  ) : failed ? (
    <View className="flex-row items-center gap-2">
      <Text className="text-caption text-muted">
        Couldn&apos;t reach {name}.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Retry reply from ${name}`}
        className="min-h-11 justify-center px-2"
        onPress={() => match && retryReply(match.id)}
      >
        <Text className="text-caption font-bold text-primary">Retry</Text>
      </Pressable>
    </View>
  ) : null;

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
        <View className="px-[18px]">
          <ChatHeader
            panda={panda}
            onBack={goBack}
            onMore={match ? () => setMenuOpen(true) : undefined}
          />
        </View>
        {!match && matchesStatus === "loading" ? (
          <LoadingState />
        ) : !match && matchesStatus === "error" ? (
          <ErrorState
            className="mx-[18px] flex-1 justify-center p-7"
            message="Chats could not be loaded."
            onRetry={reload}
          />
        ) : !match ? (
          <ErrorState
            className="mx-[18px] flex-1 justify-center p-7"
            emoji="giga_sad"
            title="Chat not found"
            message="This conversation does not exist or was removed."
            action={{ label: "Back to Matches", onPress: goBack }}
          />
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              className="flex-1"
              contentContainerClassName="flex-grow gap-2 px-[18px] py-2"
              onContentSizeChange={() =>
                scrollRef.current?.scrollToEnd({ animated: true })
              }
              // The keyboard or a tray shrinks the thread; keep the newest message in view.
              onLayout={() =>
                scrollRef.current?.scrollToEnd({ animated: false })
              }
            >
              {messages.length === 0 ? (
                // Empty thread: a quiet intro like messaging apps, not a boxed empty state.
                <View className="flex-1 items-center justify-center gap-2 py-8">
                  <PandaAvatar panda={pandaForAvatar} size={88} />
                  <Text className="mt-2 text-section font-extrabold text-ink">
                    {name}
                  </Text>
                  <Text className="text-caption text-muted">
                    You matched on{" "}
                    {new Date(match.matchedAt).toLocaleDateString()}
                  </Text>
                  <Text className="text-caption text-muted">
                    Say hi to start the conversation.
                  </Text>
                </View>
              ) : (
                <>
                  <Text className="mb-2 text-center text-caption text-muted">
                    You matched with {name} on{" "}
                    {new Date(match.matchedAt).toLocaleDateString()}
                  </Text>
                  {messages.map((message) => (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      panda={pandaForAvatar}
                      showStatus={message.id === lastMineId}
                      onRetry={() => retryMessage(match.id, message.id)}
                    />
                  ))}
                </>
              )}
              {status}
            </ScrollView>
            <ChatComposer
              onSend={send}
              onGift={sendGift}
              bottomInset={bottomInset}
            />
            <ChatOptionsModal
              visible={menuOpen}
              name={name}
              onClose={() => setMenuOpen(false)}
              onViewProfile={() => {
                setMenuOpen(false);
                // Push even without panda data, so the profile shows its "not found" state.
                router.push({
                  pathname: "/profile",
                  params: { id: match.pandaId, from: "chat" },
                });
              }}
              onUnmatch={() => {
                // Local store only for now; the backend will own unmatching later.
                setMenuOpen(false);
                pendingRemoval.current = () => removeMatch(match.id);
                goBack();
              }}
              onReport={() =>
                router.push({
                  pathname: "/report",
                  params: { id: match.pandaId, from: "chat" },
                })
              }
              onBlock={() => {
                setMenuOpen(false);
                pendingRemoval.current = () => blockPanda(match.pandaId);
                goBack();
              }}
            />
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
