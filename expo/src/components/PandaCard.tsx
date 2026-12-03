import { Text, View } from "react-native";

import type { Panda } from "../types";
import { Card } from "./Card";
import { decorativeA11y } from "./Decor";

export function PandaCard({ panda }: { panda: Panda }) {
  return (
    <Card className="flex-1 gap-3 overflow-hidden rounded-lg p-4">
      {/* No photos exist yet, so a big ink initial stands in for one. */}
      <View
        {...decorativeA11y}
        className="min-h-[100px] flex-1 items-center justify-center rounded-md bg-ink"
      >
        <Text className="text-[96px] font-extrabold text-card">
          {panda.name.charAt(0)}
        </Text>
      </View>
      <View className="gap-1">
        <Text className="text-[28px] font-extrabold text-ink">
          {panda.name}, {panda.age}
        </Text>
        <Text className="text-[14px] text-muted">
          {panda.distanceKm} km away · {panda.location}
        </Text>
        {panda.trait ? (
          <Text className="text-[15px] font-bold text-primary">
            {panda.trait}
          </Text>
        ) : null}
        <Text numberOfLines={3} className="text-[15px] leading-[22px] text-ink">
          {panda.bio}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {panda.interests.map((interest) => (
          <View
            key={interest}
            className="rounded-full border border-primary px-3 py-1"
          >
            <Text className="text-[13px] text-primary">{interest}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
