import { Pressable, Text, View } from "react-native";

import type { Panda } from "../types";
import { Card } from "./Card";
import { PandaAvatar } from "./PandaAvatar";

export function PandaRow({
  panda,
  onPress,
}: {
  panda: Panda;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${panda.name}, ${panda.age}${panda.distanceKm === undefined ? "" : `, ${panda.distanceKm} km away`}. Open profile`}
      className="active:opacity-80"
      onPress={onPress}
    >
      <Card className="flex-row items-center gap-3 rounded-[7px] p-3">
        <PandaAvatar panda={panda} />
        <View className="min-w-0 flex-1">
          <Text className="text-button font-extrabold text-ink">
            {panda.name}, {panda.age}
          </Text>
          <Text numberOfLines={1} className="text-caption text-muted">
            {panda.trait ?? panda.bio}
          </Text>
        </View>
        {panda.distanceKm === undefined ? null : (
          <Text className="text-meta text-muted">{panda.distanceKm} km</Text>
        )}
      </Card>
    </Pressable>
  );
}
