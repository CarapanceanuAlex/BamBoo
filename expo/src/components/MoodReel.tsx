import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { userMessage } from "../api";
import { isOwnPost, paywallLabel } from "../moodPosts";
import { isDoubleTap } from "../moodReels";
import { tiers } from "../tiers";
import { useMood, usePostCreator } from "../state/mood";
import { useWallet } from "../state/wallet";
import { timeAgoLabel } from "../time";
import { useAppTheme } from "../theme";
import type { MoodPost } from "../types";
import { thumbnailFallbackUrl, thumbnailUrl, videoCredit } from "../videoEmbed";
import { Button } from "./Button";
import { CurrencyIcon, decorativeA11y, TierBadge } from "./Decor";
import { EmojiText } from "./EmojiText";
import { FieldError } from "./FieldError";
import { LikeHeart } from "./LikeHeart";
import { PandaAvatar } from "./PandaAvatar";
import { PhotoCredit } from "./PandaCard";
import { VideoEmbed } from "./VideoEmbed";

// Blurred, dimmed picture behind a page (a photo, or a video's thumbnail); plain dark when there is none.
function ReelBackdrop({
  uri,
  fallbackUri = null,
}: {
  uri: string | null;
  // Shown instead when `uri` fails to load.
  fallbackUri?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const shown = failed && fallbackUri ? fallbackUri : uri;
  if (!shown) return null;
  return (
    <Image
      {...decorativeA11y}
      source={{ uri: shown }}
      onError={() => setFailed(true)}
      blurRadius={24}
      resizeMode="cover"
      style={{
        position: "absolute",
        width: "100%",
        height: "100%",
        opacity: 0.5,
      }}
    />
  );
}

const unlockButtonClass =
  "min-h-[44px] flex-row items-center justify-center gap-2 px-4 py-2";

// Fills the page of a post the user cannot see yet: a blurred, dimmed photo with the card that opens it.
function LockedPost({ post }: { post: MoodPost }) {
  const router = useRouter();
  const { colors, ui } = useAppTheme();
  const { unlockPost } = useMood();
  const { coins } = useWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const video = post.media.kind === "video" ? post.media.video : null;
  const backdrop =
    post.media.kind === "photo"
      ? post.media.photo.thumbUrl
      : thumbnailUrl(post.media.video);
  const { requiredTier, coinPrice } = post;

  const unlock = async () => {
    setBusy(true);
    setError("");
    try {
      await unlockPost(post.id);
    } catch (e) {
      setError(userMessage(e, "Could not unlock this post. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      className="absolute inset-0 items-center justify-center p-4"
      style={{ backgroundColor: colors.shadowDeep }}
    >
      <ReelBackdrop
        uri={backdrop}
        fallbackUri={video ? thumbnailFallbackUrl(video) : null}
      />
      <View className="max-w-full items-center gap-2 rounded-[7px] border-2 border-primary bg-card-overlay p-4">
        <MaterialCommunityIcons
          name="lock"
          size={ui(28)}
          color={colors.primary}
          {...decorativeA11y}
        />
        <Text className="text-center text-body font-extrabold text-ink">
          Members only
        </Text>
        {requiredTier ? (
          <Button
            variant={requiredTier === "premium" ? "gold" : "primary"}
            icon="star-four-points"
            label={tiers[requiredTier].name}
            accessibilityLabel={`Get ${tiers[requiredTier].name} to unlock`}
            onPress={() =>
              router.push({
                pathname: "/paywall",
                params: { plan: requiredTier },
              })
            }
            className={unlockButtonClass}
          />
        ) : null}
        {requiredTier && coinPrice !== undefined ? (
          <Text className="text-caption text-muted">or</Text>
        ) : null}
        {coinPrice !== undefined ? (
          <Button
            variant="secondary"
            label={`${coinPrice} coins`}
            accessibilityLabel={`Unlock with ${coinPrice} coins`}
            leading={<CurrencyIcon kind="coin" size={ui(20)} />}
            loading={busy}
            onPress={() => void unlock()}
            className={unlockButtonClass}
          />
        ) : null}
        {error ? <FieldError>{error}</FieldError> : null}
        {error && coinPrice !== undefined && coins < coinPrice ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push("/shop")}
            className="min-h-11 justify-center active:opacity-80"
          >
            <Text className="text-caption font-bold text-primary underline">
              Get coins in the Shop
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

// The share sheet exists on phones; on the web only where the browser has navigator.share. Elsewhere the link is copied.
const hasShareSheet =
  Platform.OS !== "web" ||
  (typeof navigator !== "undefined" && "share" in navigator);
const COPIED_MS = 1500;

// A round panel over the media for the right-hand buttons: readable on any photo, light or dark.
const railPill =
  "min-w-[52px] items-center justify-center gap-1 rounded-full bg-card-overlay px-2 py-2";

// Big heart in the middle after a double tap on a photo.
function HeartPop({ pop }: { pop: SharedValue<number> }) {
  const { colors, ui } = useAppTheme();
  const style = useAnimatedStyle(() => {
    const v = pop.get();
    return {
      opacity: v <= 0 ? 0 : v <= 1 ? 1 : Math.max(2 - v, 0),
      transform: [{ scale: Math.min(v, 1) * 1.1 }],
    };
  });
  return (
    <Animated.View
      {...decorativeA11y}
      style={[
        {
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        },
        style,
      ]}
    >
      <MaterialCommunityIcons
        name="heart"
        size={ui(120)}
        color={colors.lucky}
      />
    </Animated.View>
  );
}

// One full-page post of the BamBOOning reels: media filling the page, the creator's buttons on the right, name and caption
// at the bottom left. `active` = this page is in view (a video plays only then); `autoplay` = it may start by itself.
export function MoodReel({
  post,
  height,
  active,
  autoplay,
  onOpenComments,
  onOpenOwnMenu,
}: {
  post: MoodPost;
  height: number;
  active: boolean;
  autoplay: boolean;
  // Opens the comments sheet over the reel.
  onOpenComments: (postId: string) => void;
  // Opens the delete menu of one of my posts.
  onOpenOwnMenu: (postId: string) => void;
}) {
  const router = useRouter();
  const { colors, ui } = useAppTheme();
  const reduced = useReducedMotion();
  const { likePost } = useMood();
  const [expanded, setExpanded] = useState(false);
  // The buttons' width, so the caption panel stops short of them at any text size.
  const [railWidth, setRailWidth] = useState(0);
  const [pageWidth, setPageWidth] = useState(0);
  const lastTap = useRef(0);
  const pop = useSharedValue(0);
  // A check on the share button for a moment after the link went to the clipboard.
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    AccessibilityInfo.announceForAccessibility("Link copied");
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const creator = usePostCreator(post);
  if (!creator) return null;
  const mine = isOwnPost(post);
  const paywall = mine ? paywallLabel(post) : null;

  const openComments = () => onOpenComments(post.id);
  const share = () => {
    const message = `Check out ${creator.name} on BamBOOning`;
    const url =
      Platform.OS === "web" ? `${window.location.origin}/bamboon` : undefined;
    if (hasShareSheet) {
      Share.share(url ? { message, url } : { message }).catch(() => {});
      return;
    }
    navigator.clipboard
      ?.writeText(`${message} ${url}`)
      .then(() => setCopied(true))
      .catch(() => {});
  };
  // Double tap likes (never unlikes), with a heart popping up in the middle.
  const tapPhoto = () => {
    const now = Date.now();
    if (!isDoubleTap(lastTap.current, now)) {
      lastTap.current = now;
      return;
    }
    lastTap.current = 0;
    if (!post.likedByMe) likePost(post.id);
    if (!reduced) {
      pop.set(0);
      pop.set(
        withSequence(
          withSpring(1, { damping: 8, stiffness: 260 }),
          withDelay(350, withTiming(2, { duration: 250 })),
        ),
      );
    }
  };

  const media = post.media;
  const caption = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={expanded ? "Show less" : "Show the full caption"}
      onPress={() => setExpanded((open) => !open)}
      className="active:opacity-80"
    >
      <EmojiText
        text={post.caption}
        fontSize={16}
        numberOfLines={expanded ? undefined : 2}
        className="text-body leading-body text-ink"
      />
    </Pressable>
  );
  return (
    <View
      style={{
        height,
        overflow: "hidden",
        backgroundColor: colors.shadowDeep,
      }}
      onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}
    >
      {post.locked ? (
        <LockedPost post={post} />
      ) : media.kind === "photo" ? (
        // Only a double tap lives here (like); the Like button is the accessible way, so it is not a control of its own.
        <Pressable
          accessible={false}
          onPress={tapPhoto}
          className="absolute inset-0"
        >
          <Image
            accessibilityRole="image"
            accessibilityLabel={media.photo.alt}
            source={{ uri: media.photo.url }}
            resizeMode="cover"
            style={{ width: "100%", height: "100%" }}
          />
        </Pressable>
      ) : (
        <VideoEmbed
          key={active ? "on" : "off"}
          video={media.video}
          title={post.caption}
          active={active}
          autoplay={autoplay}
          width={pageWidth}
          height={height}
        />
      )}
      {!post.locked && media.kind === "photo" ? <HeartPop pop={pop} /> : null}

      {/* Two separate absolute blocks, so the photo between them still takes taps (box-none does not exist on web). */}
      <View
        className="absolute bottom-3 left-4 gap-1 rounded-[7px] bg-card-overlay p-3"
        style={{ right: railWidth + ui(28) }}
      >
        <View className="flex-row items-center gap-1">
          <Text
            numberOfLines={1}
            className="shrink text-body font-extrabold text-ink"
          >
            {mine ? "You" : creator.name}
          </Text>
          {mine ? null : (
            <>
              <MaterialCommunityIcons
                name="check-decagram"
                size={ui(16)}
                color={colors.primary}
                accessibilityLabel="Verified"
              />
              <Text className="text-meta text-muted">creator</Text>
            </>
          )}
        </View>
        {expanded ? (
          <ScrollView nestedScrollEnabled style={{ maxHeight: height * 0.4 }}>
            {caption}
          </ScrollView>
        ) : (
          caption
        )}
        <Text className="text-meta text-muted">
          {timeAgoLabel(post.postedAt)}
        </Text>
        {paywall ? (
          <View className="flex-row items-center gap-1">
            <MaterialCommunityIcons
              name="lock-outline"
              size={ui(14)}
              color={colors.muted}
              {...decorativeA11y}
            />
            <Text className="text-meta font-bold text-muted">{paywall}</Text>
          </View>
        ) : null}
        {post.locked ? null : media.kind === "photo" ? (
          <PhotoCredit photo={media.photo} links />
        ) : (
          <Text className="text-meta text-muted">
            {videoCredit(media.video)}
          </Text>
        )}
      </View>

      <View
        className="absolute bottom-3 right-4 items-center gap-3"
        onLayout={(e) => setRailWidth(e.nativeEvent.layout.width)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            mine ? "Open your account" : `Open ${creator.name}'s profile`
          }
          onPress={() =>
            mine
              ? router.navigate("/account")
              : router.push({
                  pathname: "/profile",
                  params: { id: post.pandaId },
                })
          }
          hitSlop={6}
          className="active:opacity-80"
        >
          <PandaAvatar panda={creator} size={48} />
          {creator.tier ? (
            <View className="absolute -bottom-1 -right-1">
              <TierBadge tier={creator.tier} size="sm" />
            </View>
          ) : null}
        </Pressable>
        <View className={railPill}>
          <LikeHeart
            liked={post.likedByMe}
            onToggle={() => likePost(post.id)}
            subject="post"
            disabled={post.locked}
            size={28}
          />
          <Text className="text-meta font-bold text-ink">{post.likeCount}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Comments, ${post.commentCount}`}
          accessibilityState={{ disabled: post.locked }}
          disabled={post.locked}
          onPress={openComments}
          className={`${railPill} min-h-11 active:opacity-80 ${post.locked ? "opacity-40" : ""}`}
        >
          <MaterialCommunityIcons
            name="comment-outline"
            size={ui(26)}
            color={colors.ink}
          />
          <Text className="text-meta font-bold text-ink">
            {post.commentCount}
          </Text>
        </Pressable>
        {mine ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Post options"
            onPress={() => onOpenOwnMenu(post.id)}
            className={`${railPill} h-[52px] active:opacity-80`}
          >
            <MaterialCommunityIcons
              name="dots-horizontal"
              size={ui(24)}
              color={colors.ink}
            />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            copied ? "Link copied" : `Share ${creator.name}'s post`
          }
          onPress={share}
          className={`${railPill} h-[52px] active:opacity-80`}
        >
          <MaterialCommunityIcons
            name={copied ? "check" : "share-variant-outline"}
            size={ui(24)}
            color={copied ? colors.primary : colors.ink}
          />
        </Pressable>
      </View>
    </View>
  );
}
