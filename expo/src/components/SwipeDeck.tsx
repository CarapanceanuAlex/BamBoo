import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Ref } from "react";
import { useImperativeHandle, useRef } from "react";
import { Pressable, View } from "react-native";

import { useAppTheme } from "../theme";
import type { Panda, SwipeDirection } from "../types";
import { decorativeA11y } from "./Decor";
import { PandaCard } from "./PandaCard";
import { SwipeCard, type SwipeCardHandle } from "./SwipeCard";

type SwipeDeckProps = {
  // Remaining pandas, top card first; must not be empty.
  pandas: Panda[];
  onSwiped: (panda: Panda, direction: SwipeDirection) => void;
  onOpenProfile: (panda: Panda) => void;
  onUndo: () => void;
  canUndo: boolean;
  // Lets the screen swipe the top card, e.g. after a choice made on the profile page.
  ref?: Ref<SwipeCardHandle>;
};

export function SwipeDeck({
  pandas,
  onSwiped,
  onOpenProfile,
  onUndo,
  canUndo,
  ref,
}: SwipeDeckProps) {
  const { colors } = useAppTheme();
  const cardRef = useRef<SwipeCardHandle>(null);
  useImperativeHandle(ref, () => ({
    swipe: (direction) => cardRef.current?.swipe(direction),
  }));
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
          onOpenProfile={() => onOpenProfile(top)}
        />
      </View>
      <View className="flex-row items-center justify-center gap-5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Undo last swipe"
          accessibilityState={{ disabled: !canUndo }}
          disabled={!canUndo}
          onPress={onUndo}
          className={`h-10 w-10 items-center justify-center rounded-full border-2 border-muted bg-card active:opacity-80 ${canUndo ? "" : "opacity-40"}`}
        >
          <MaterialCommunityIcons
            name="undo-variant"
            size={20}
            color={colors.muted}
          />
        </Pressable>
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
          accessibilityLabel={`Super-like ${top.name}`}
          onPress={() => cardRef.current?.swipe("superlike")}
          className="h-12 w-12 items-center justify-center rounded-full border-2 border-accent bg-card active:opacity-80"
        >
          <MaterialCommunityIcons name="star" size={24} color={colors.accent} />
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
