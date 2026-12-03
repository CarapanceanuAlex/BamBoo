import { Pressable, Text, View } from "react-native";

import type { Panda } from "../types";
import { Card } from "./Card";
import { InkSeal } from "./Decor";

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
      accessibilityLabel={`${panda.name}, ${panda.age}, ${panda.distanceKm} km away. Open profile`}
      className="active:opacity-80"
      onPress={onPress}
    >
      <Card className="flex-row items-center gap-3 rounded-[7px] p-3">
        <InkSeal glyph={panda.name.charAt(0)} />
        <View className="min-w-0 flex-1">
          <Text className="text-[16px] font-extrabold text-ink">
            {panda.name}, {panda.age}
          </Text>
          <Text numberOfLines={1} className="text-[13px] text-muted">
            {panda.trait ?? panda.bio}
          </Text>
        </View>
        <Text className="text-[12px] text-muted">{panda.distanceKm} km</Text>
      </Card>
    </Pressable>
  );
}
