import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import {
  Image,
  Linking,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";

import { getInterests, sharedFirst } from "../interests";
import { isImpostor } from "../data";
import { useSession } from "../state/session";
import { useSubscription } from "../state/subscription";
import { tierHasPerk } from "../tiers";
import { useAppTheme } from "../theme";
import type { Panda, Photo } from "../types";
import { timeAgo } from "../time";
import { AiTag } from "./AiTag";
import { Card } from "./Card";
import { decorativeA11y, TierBadge } from "./Decor";
import { EmojiText } from "./EmojiText";

const creditClass = "text-meta text-muted";

// Swipe cards show plain text so no pressable fights the pan gesture; the gallery's links open Unsplash.
export function PhotoCredit({
  photo,
  links,
}: {
  photo: Photo;
  links: boolean;
}) {
  // The user's own photo has no credit.
  if (photo.source === "user") return null;
  if (!links) {
    return (
      <Text className={creditClass}>Photo by {photo.author} on Unsplash</Text>
    );
  }
  return (
    <Text className={creditClass}>
      Photo by{" "}
      <Text
        accessibilityRole="link"
        className="underline"
        onPress={() => Linking.openURL(photo.authorUrl)}
      >
        {photo.author}
      </Text>{" "}
      on{" "}
      <Text
        accessibilityRole="link"
        className="underline"
        onPress={() => Linking.openURL(photo.unsplashUrl)}
      >
        Unsplash
      </Text>
    </Text>
  );
}

// gallery: the profile page pages through every photo; swipe cards show only the first.
function PandaPhotos({ panda, gallery }: { panda: Panda; gallery: boolean }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState(0);
  const photos = gallery ? panda.photos : panda.photos.slice(0, 1);
  const current = photos[index] ?? photos[0];

  // No photo yet: keep the big ink initial.
  if (!current) {
    return (
      <View
        {...decorativeA11y}
        className="min-h-[100px] flex-1 items-center justify-center rounded-md bg-ink"
      >
        <Text className="text-hero-glyph font-extrabold text-card">
          {panda.name.charAt(0)}
        </Text>
      </View>
    );
  }

  const onLayout = (e: LayoutChangeEvent) =>
    setSize({
      width: e.nativeEvent.layout.width,
      height: e.nativeEvent.layout.height,
    });

  return (
    // The profile scrolls, where flex-1 would shrink the photo as the bio grows, so it gets a fixed ratio.
    <View className={gallery ? "gap-1" : "min-h-[100px] flex-1 gap-1"}>
      <View
        className={`overflow-hidden rounded-md bg-ink ${gallery ? "" : "min-h-[100px] flex-1"}`}
        style={gallery ? { aspectRatio: 3 / 4 } : undefined}
        onLayout={onLayout}
      >
        {gallery ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              // Before layout the width is 0, so any index would be garbage.
              if (size.width === 0) return;
              const page = Math.round(
                e.nativeEvent.contentOffset.x / size.width,
              );
              setIndex(Math.min(Math.max(page, 0), photos.length - 1));
            }}
          >
            {photos.map((photo) => (
              <Image
                key={photo.id}
                accessibilityLabel={`Photo of ${panda.name}`}
                source={{ uri: photo.url }}
                resizeMode="cover"
                style={{ width: size.width, height: size.height }}
              />
            ))}
          </ScrollView>
        ) : (
          <Image
            accessibilityLabel={`Photo of ${panda.name}`}
            source={{ uri: current.url }}
            resizeMode="cover"
            style={{ width: size.width, height: size.height }}
          />
        )}
        {gallery && photos.length > 1 ? (
          <View
            {...decorativeA11y}
            className="absolute right-2 top-2 rounded-full bg-ink px-2 py-[2px]"
          >
            <Text className="text-meta font-bold text-card">
              {index + 1}/{photos.length}
            </Text>
          </View>
        ) : null}
      </View>
      <PhotoCredit photo={current} links={gallery} />
    </View>
  );
}

// bioLines: cap the bio on swipe cards; the profile page leaves it out to show it all.
export function PandaCard({
  panda,
  bioLines,
  preview = false,
}: {
  panda: Panda;
  bioLines?: number;
  // Your own card on Account: no distance, which is only known to others.
  preview?: boolean;
}) {
  const { colors } = useAppTheme();
  const mine = useSession().user?.profile?.interests ?? [];
  const { tier } = useSubscription();
  // Premium radar: a hint only; reporting stays manual.
  const suspicious = tierHasPerk(tier, "impostorRadar") && isImpostor(panda);
  // Only the profile page (no bio cap) shows the note; swipe cards stay compact.
  const status = bioLines === undefined ? panda.status : undefined;
  return (
    <Card className="flex-1 gap-3 overflow-hidden rounded-[7px] p-4">
      <PandaPhotos panda={panda} gallery={bioLines === undefined} />
      <View className="gap-1">
        <View className="flex-row items-center gap-2">
          <Text
            numberOfLines={1}
            className="shrink text-card-name font-extrabold text-ink"
          >
            {panda.name}, {panda.age}
          </Text>
          <TierBadge tier={panda.tier} />
        </View>
        <Text className="text-label text-muted">
          {preview || panda.distanceKm === undefined
            ? panda.location
            : `${panda.distanceKm} km away · ${panda.location}`}
        </Text>
        {status ? (
          <View className="flex-row items-center gap-2 self-start rounded-2xl border border-border bg-background px-3 py-1">
            <EmojiText
              text={status.text}
              className="shrink text-label italic text-ink"
            />
            <Text className="text-meta text-muted">
              · {timeAgo(status.updatedAt)}
            </Text>
          </View>
        ) : null}
        {panda.trait ? (
          <Text className="text-body font-bold text-primary">
            {panda.trait}
          </Text>
        ) : null}
        {panda.kind === "ai" || suspicious || panda.boosted ? (
          <View className="flex-row items-center gap-2">
            {panda.kind === "ai" ? <AiTag /> : null}
            {panda.boosted ? (
              <View className="flex-row items-center gap-1 rounded-full border border-lucky px-2 py-[1px]">
                <MaterialCommunityIcons
                  name="fire"
                  size={14}
                  color={colors.lucky}
                />
                <Text className="text-meta font-bold text-ink">Boosted</Text>
              </View>
            ) : null}
            {suspicious ? (
              <View className="flex-row items-center gap-1 rounded-full border border-gold px-2 py-[1px]">
                <MaterialCommunityIcons
                  name="incognito"
                  size={14}
                  color={colors.gold}
                />
                <Text className="text-meta font-bold text-ink">
                  Something seems off…
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <Text
          numberOfLines={bioLines}
          className="text-body leading-body text-ink"
        >
          {panda.bio}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {getInterests(sharedFirst(panda.interests, mine)).map((interest) => {
          // Shared interests are filled, the rest outlined.
          const shared = mine.includes(interest.id);
          return (
            <View
              key={interest.id}
              className={`flex-row items-center gap-1 rounded-full border border-primary px-3 py-1 ${shared ? "bg-primary" : ""}`}
            >
              <MaterialCommunityIcons
                name={interest.icon}
                size={14}
                color={shared ? colors.onPrimary : colors.primary}
                {...decorativeA11y}
              />
              <Text
                className={`text-caption ${shared ? "font-bold text-on-primary" : "text-primary"}`}
              >
                {interest.label}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
