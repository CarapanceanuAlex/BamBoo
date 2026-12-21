import { useRouter } from "expo-router";
import { Image, Text, View } from "react-native";

import photos from "../data/photos.json";
import type { Ad } from "../deckAds";
import type { UnsplashPhoto } from "../types";
import { useWallet } from "../state/wallet";
import { formatPrice, tiers } from "../tiers";
import { Button } from "./Button";
import { Card } from "./Card";
import { decorativeA11y, TierBadge } from "./Decor";
import { PhotoCredit } from "./PandaCard";

// A blurred stock photo for the plan ad; its Unsplash credit stays under it.
const adPhoto = photos.p1[0] as UnsplashPhoto;

// "Earn & spend!" art: coins and bamboo bundles.
const promotion = require("../../../assets/promotion.png");

function AdTag() {
  return (
    <View className="self-start rounded-[3px] border border-muted bg-card px-1">
      <Text className="text-micro font-bold text-muted">Ad</Text>
    </View>
  );
}

// A deck card that is an ad (Free plan only). Swiping it away just dismisses it; the body is not tappable.
// The image sits in a pointerEvents "none" layer so the card keeps the pointer, like PandaCard in SwipeCard.
export function AdCard({ ad }: { ad: Ad }) {
  const router = useRouter();
  const { canClaim } = useWallet();

  if (ad.kind === "plan") {
    return (
      <Card className="flex-1 gap-3 overflow-hidden rounded-[7px] p-4">
        <View className="min-h-[100px] flex-1 gap-1">
          <View className="min-h-[100px] flex-1 overflow-hidden rounded-md bg-ink">
            {adPhoto ? (
              <View
                style={{
                  position: "absolute",
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                  pointerEvents: "none",
                }}
              >
                <Image
                  {...decorativeA11y}
                  source={{ uri: adPhoto.url }}
                  blurRadius={24}
                  resizeMode="cover"
                  style={{
                    width: "100%",
                    height: "100%",
                  }}
                />
              </View>
            ) : null}
            <View className="absolute left-2 top-2">
              <AdTag />
            </View>
          </View>
          {adPhoto ? <PhotoCredit photo={adPhoto} links={false} /> : null}
        </View>
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="text-heading font-extrabold text-ink"
          >
            You could find love on your next swipe
          </Text>
          <View className="flex-row items-center gap-2">
            <TierBadge tier={ad.tier} />
            <Text className="shrink text-body leading-body text-ink">
              {tiers[ad.tier].name} for just {formatPrice(ad.tier)}
            </Text>
          </View>
          <Button
            variant="gold"
            label="See plans in the Shop"
            onPress={() => router.navigate("/shop")}
          />
        </View>
      </Card>
    );
  }

  return (
    <Card className="flex-1 gap-3 overflow-hidden rounded-[7px] p-4">
      <AdTag />
      <View
        {...decorativeA11y}
        className="min-h-[100px] flex-1 items-center justify-center"
        style={{ pointerEvents: "none" }}
      >
        <Image
          {...decorativeA11y}
          source={promotion}
          resizeMode="contain"
          style={{ width: "100%", height: "100%" }}
        />
      </View>
      <View className="gap-2">
        <Text
          accessibilityRole="header"
          className="text-heading font-extrabold text-ink"
        >
          {canClaim
            ? "Don't forget your free bamboo today!"
            : "Running low? Grab a bamboo pack in the Shop."}
        </Text>
        <Button
          label={canClaim ? "Claim in the Shop" : "Visit the Shop"}
          onPress={() => router.navigate("/shop")}
        />
      </View>
    </Card>
  );
}
