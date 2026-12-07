import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { userMessage } from "../api";
import { useGifsEnabled } from "../api/gifs";
import { emojiStandIns, standInsToTokens, type EmojiName } from "../emojis";
import { giftAmount } from "../gifts";
import { toSentGif, type Gif } from "../gifsKlipy";
import { MAX_COMMENT_LENGTH } from "../moodPosts";
import { authorName, threadParentId } from "../moodThreads";
import { newClientId, useMood } from "../state/mood";
import { useSession } from "../state/session";
import { useAppTheme } from "../theme";
import type { Gift, MoodComment } from "../types";
import { CurrencyIcon } from "./Decor";
import { ComposerTools, EmojiButton } from "./ComposerTools";
import { EmojiTray } from "./EmojiTray";
import { FieldError } from "./FieldError";
import { GifDraft } from "./GifDraft";
import { GifPicker } from "./GifPicker";
import { GiftTray } from "./GiftTray";

export type CommentComposerHandle = {
  // Puts the composer in reply mode for this comment or reply and focuses the input.
  startReply: (comment: MoodComment) => void;
};

// The comment box of the sheet: text, a GIF and a gift (picked from a tray, kept as chips until Send), and a reply bar.
// Everything is posted as one comment; a failed send puts the draft back and a retry of the same draft reuses its clientId.
export function CommentComposer({
  postId,
  sheetHeight,
  onLeave,
  onReplySent,
  ref,
}: {
  postId: string;
  sheetHeight: number;
  // The gift tray is about to open the Shop: close the sheet at once so the Shop is not covered.
  onLeave: () => void;
  // A reply was sent under this top-level comment: open its thread.
  onReplySent: (parentId: string) => void;
  ref?: Ref<CommentComposerHandle>;
}) {
  const { colors, ui } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const { addComment } = useMood();
  const input = useRef<TextInput>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [focused, setFocused] = useState(false);
  const gifAvailable = useGifsEnabled();
  // One tray above the row at a time (emoji, GIF search or gift), like the chat composer; the paperclip menu is a popover.
  const [tray, setTray] = useState<"emoji" | "gif" | "gift" | null>(null);
  const [gift, setGift] = useState<Gift | null>(null);
  const [gifDraft, setGifDraft] = useState<Gif | null>(null);
  const [replyingTo, setReplyingTo] = useState<MoodComment | null>(null);
  // The clientId of a failed send and the draft it belonged to: the same draft sent again reuses it.
  const [failed, setFailed] = useState<{ id: string; draft: string } | null>(
    null,
  );

  useImperativeHandle(ref, () => ({
    startReply: (comment) => {
      setReplyingTo(comment);
      input.current?.focus();
    },
  }));

  const send = async () => {
    const typed = text.trim();
    // The input holds Unicode stand-ins for custom emoji; the comment stores :name: tokens.
    const body = standInsToTokens(typed);
    const sentGif = gifDraft;
    const sentGift = gift;
    const target = replyingTo;
    if (!body && !sentGif && !sentGift) return;
    if (body.length > MAX_COMMENT_LENGTH) {
      setError(`Comments can be up to ${MAX_COMMENT_LENGTH} characters.`);
      return;
    }
    const draft = JSON.stringify([body, sentGif?.url, sentGift, target?.id]);
    const clientId = failed?.draft === draft ? failed.id : newClientId();
    setError("");
    setText("");
    setGifDraft(null);
    setGift(null);
    setReplyingTo(null);
    setTray(null);
    if (target) onReplySent(threadParentId(target));
    try {
      await addComment(postId, {
        text: body,
        ...(sentGif ? { gif: toSentGif(sentGif) } : {}),
        ...(sentGift ? { gift: sentGift } : {}),
        ...(target ? { replyingTo: target } : {}),
        clientId,
      });
      // Only this send's record: another draft's failure must keep its clientId for the retry.
      setFailed((f) => (f?.id === clientId ? null : f));
    } catch (e) {
      // Taken back: the draft returns, except where the user already started something new.
      setFailed({ id: clientId, draft });
      setText((now) => (now === "" ? typed : now));
      setGifDraft((now) => now ?? sentGif);
      setGift((now) => now ?? sentGift);
      setReplyingTo((now) => now ?? target);
      setError(userMessage(e, "Could not post your comment. Try again."));
    }
  };

  const canSend = text.trim().length > 0 || gift !== null || gifDraft !== null;
  return (
    <View style={{ paddingBottom: insets.bottom }}>
      {tray === "emoji" ? (
        <EmojiTray
          onPick={(name: EmojiName) => setText((t) => t + emojiStandIns[name])}
        />
      ) : null}
      {tray === "gif" && user ? (
        <GifPicker
          customer={user.id}
          onPick={(picked) => {
            // Waits in the draft with the text; Send posts them together.
            setGifDraft(picked);
            setTray(null);
            input.current?.focus();
          }}
          onClose={() => setTray(null)}
        />
      ) : null}
      {tray === "gift" ? (
        <ScrollView
          style={{ maxHeight: sheetHeight * 0.5 }}
          keyboardShouldPersistTaps="handled"
        >
          <GiftTray
            actionVerb="Add"
            onGift={(picked) => {
              setGift(picked);
              setTray(null);
            }}
            onLeave={onLeave}
          />
        </ScrollView>
      ) : null}
      {replyingTo ? (
        <View className="flex-row items-center gap-2 px-[18px] pt-2">
          <Text className="flex-1 text-caption text-muted">
            Replying to {authorName(replyingTo.authorId)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel the reply"
            hitSlop={8}
            onPress={() => setReplyingTo(null)}
            className="h-9 w-9 items-center justify-center active:opacity-80"
          >
            <MaterialCommunityIcons
              name="close"
              size={ui(18)}
              color={colors.muted}
            />
          </Pressable>
        </View>
      ) : null}
      {gift || gifDraft ? (
        <View className="flex-row flex-wrap items-center gap-2 px-[18px] pt-2">
          {gift ? (
            <View className="min-h-11 flex-row items-center gap-2 rounded-full border border-primary bg-card pl-3 pr-1">
              <CurrencyIcon kind={gift.kind} size={ui(22)} />
              <Text className="text-label font-bold text-ink">
                {giftAmount(gift)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove the gift: ${giftAmount(gift)}`}
                hitSlop={6}
                onPress={() => setGift(null)}
                className="h-9 w-9 items-center justify-center active:opacity-80"
              >
                <MaterialCommunityIcons
                  name="close"
                  size={ui(18)}
                  color={colors.muted}
                />
              </Pressable>
            </View>
          ) : null}
          {gifDraft ? (
            <GifDraft gif={gifDraft} onRemove={() => setGifDraft(null)} />
          ) : null}
        </View>
      ) : null}
      {error ? (
        <View className="px-[18px] pt-2">
          <FieldError>{error}</FieldError>
        </View>
      ) : null}
      <View className="flex-row items-end gap-1 px-3 py-3">
        <ComposerTools
          giftOpen={tray === "gift"}
          giftLabel="Add a gift"
          onToggleGift={() => setTray((v) => (v === "gift" ? null : "gift"))}
          onOpenMenu={() => setTray(null)}
          items={[
            ...(gifAvailable
              ? [
                  {
                    label: "GIF",
                    icon: "file-gif-box" as const,
                    active: tray === "gif",
                    onPress: () => setTray((v) => (v === "gif" ? null : "gif")),
                  },
                ]
              : []),
          ]}
        />
        <View
          className={`min-h-12 min-w-0 flex-1 flex-row items-end rounded-3xl border bg-background pl-4 pr-1 ${
            focused ? "border-primary" : "border-border-strong"
          }`}
        >
          <TextInput
            ref={input}
            accessibilityLabel={replyingTo ? "Add a reply" : "Add a comment"}
            placeholder={replyingTo ? "Add a reply…" : "Add a comment…"}
            placeholderTextColor={colors.muted}
            value={text}
            onChangeText={setText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            maxLength={MAX_COMMENT_LENGTH}
            returnKeyType="send"
            onSubmitEditing={() => void send()}
            className="min-w-0 flex-1 py-3 text-button leading-input text-ink"
            style={{ height: ui(48) }}
          />
          <EmojiButton
            open={tray === "emoji"}
            onToggle={() => setTray((v) => (v === "emoji" ? null : "emoji"))}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Post comment"
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          hitSlop={4}
          onPress={() => void send()}
          className={`h-12 w-12 items-center justify-center rounded-full active:opacity-80 ${
            canSend ? "bg-primary" : "bg-primary opacity-40"
          }`}
        >
          <MaterialCommunityIcons
            name="send"
            size={ui(20)}
            color={colors.onPrimary}
          />
        </Pressable>
      </View>
    </View>
  );
}
