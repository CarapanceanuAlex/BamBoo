import { useEffect, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { shadowStyle, useAppTheme } from "../theme";
import { noLeafGust } from "./LeafGust";

type SliderProps = {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  accessibilityLabel: string;
  disabled?: boolean;
};

// Integer slider (drag or tap the track). Controlled: the thumb always follows `value`.
export function Slider({
  value,
  min,
  max,
  onChange,
  accessibilityLabel,
  disabled = false,
}: SliderProps) {
  const { colors, ui } = useAppTheme();
  const [width, setWidth] = useState(0);
  const thumb = ui(28);
  const shared = useSharedValue({ min, max, width: 0, thumb, value });
  useEffect(() => {
    shared.set({ min, max, width, thumb, value });
  }, [shared, min, max, width, thumb, value]);

  const span = Math.max(width - thumb, 0);
  const fraction = max > min ? (value - min) / (max - min) : 0;
  const x = fraction * span;

  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const step = (by: number) => {
    if (!disabled && clamp(value + by) !== value) onChange(clamp(value + by));
  };

  // Maps a touch x to a step and reports it only when the integer changes.
  const pick = (touchX: number) => {
    "worklet";
    const s = shared.get();
    const room = s.width - s.thumb;
    if (room <= 0 || s.max <= s.min) return;
    const f = Math.min(1, Math.max(0, (touchX - s.thumb / 2) / room));
    const next = Math.round(s.min + f * (s.max - s.min));
    if (next !== s.value) {
      shared.set({ ...s, value: next });
      scheduleOnRN(onChange, next);
    }
  };

  // Manual X threshold keeps iOS swipe-back from taking a horizontal drag.
  const pan = Gesture.Pan()
    .enabled(!disabled)
    .activeOffsetX([-4, 4])
    .failOffsetY([-16, 16])
    .onBegin((e) => pick(e.x))
    .onUpdate((e) => pick(e.x));
  const tap = Gesture.Tap()
    .enabled(!disabled)
    .onEnd((e) => pick(e.x));

  return (
    // The detector replaces its child's ref, so the leaf-gust opt-out sits on a wrapper.
    <View ref={noLeafGust}>
      <GestureDetector gesture={Gesture.Race(pan, tap)}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={accessibilityLabel}
          accessibilityValue={{ min, max, now: value }}
          accessibilityState={{ disabled }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) =>
            step(e.nativeEvent.actionName === "increment" ? 1 : -1)
          }
          onLayout={(e: LayoutChangeEvent) =>
            setWidth(e.nativeEvent.layout.width)
          }
          style={{
            height: Math.max(ui(44), 44),
            justifyContent: "center",
            opacity: disabled ? 0.4 : 1,
            userSelect: "none",
          }}
        >
          <View
            style={{
              height: ui(6),
              borderRadius: ui(3),
              backgroundColor: colors.border,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: x + thumb / 2,
                height: "100%",
                backgroundColor: colors.primary,
              }}
            />
          </View>
          <View
            style={{
              position: "absolute",
              left: x,
              width: thumb,
              height: thumb,
              borderRadius: thumb / 2,
              backgroundColor: colors.primary,
              boxShadow: shadowStyle(colors.shadow, {
                y: 2,
                blur: 6,
                opacity: 0.3,
              }),
              pointerEvents: "none",
            }}
          />
        </View>
      </GestureDetector>
    </View>
  );
}
