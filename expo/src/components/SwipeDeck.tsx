import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRef } from "react";
import { Pressable, View } from "react-native";

import { useAppTheme } from "../theme";
import type { Panda } from "../types";
import { decorativeA11y } from "./Decor";
import { PandaCard } from "./PandaCard";
import {
  SwipeCard,
  type SwipeCardHandle,
  type SwipeDirection,
} from "./SwipeCard";

type SwipeDeckProps = {
  // Remaining pandas, top card first; must not be empty.
  pandas: Panda[];
  onSwiped: (panda: Panda, direction: SwipeDirection) => void;
};

export function SwipeDeck({ pandas, onSwiped }: SwipeDeckProps) {
  const { colors } = useAppTheme();
  const cardRef = useRef<SwipeCardHandle>(null);
  const [top, next] = pandas;

  return (
    <View className="flex-1 gap-4">
      <View className="flex-1">
        {next ? (
          <View
            key={next.id}
            pointerEvents="none"
            {...decorativeA11y}
            className="absolute inset-0 scale-[0.95]"
          >
            <PandaCard panda={next} bioLines={3} />
          </View>
        ) : null}
        <SwipeCard
          key={top.id}
          ref={cardRef}
          panda={top}
          onSwiped={(direction) => onSwiped(top, direction)}
        />
      </View>
      <View className="flex-row items-center justify-center gap-8">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pass on ${top.name}`}
          onPress={() => cardRef.current?.swipe("pass")}
          className="h-14 w-14 items-center justify-center rounded-full border-2 border-danger bg-card active:opacity-80"
        >
          <MaterialCommunityIcons
            name="close"
            size={28}
            color={colors.danger}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Like ${top.name}`}
          onPress={() => cardRef.current?.swipe("like")}
          className="h-14 w-14 items-center justify-center rounded-full bg-primary active:opacity-80"
        >
          <MaterialCommunityIcons
            name="heart"
            size={28}
            color={colors.onPrimary}
          />
        </Pressable>
      </View>
    </View>
  );
}
