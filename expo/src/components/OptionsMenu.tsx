import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef } from "react";
import {
  Modal,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { shadowStyle, useAppTheme } from "../theme";

export type OptionsMenuItem = {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
  // Shown dimmed and not pressable (e.g. the photo limit is reached).
  disabled?: boolean;
  // The item's tray is open (a one-item paperclip then offers to close it).
  active?: boolean;
};

// A small popover above the button that opened it. `anchor` is that button's top-left in window coordinates.
// Closes on a choice, an outside tap, Android back and Escape (web: react-native-web's Modal calls onRequestClose). A chosen item runs once the menu is gone
// (iOS cannot present the image picker over a Modal that is still closing).
export function OptionsMenu({
  anchor,
  items,
  onClose,
}: {
  // null = closed
  anchor: { x: number; y: number } | null;
  items: OptionsMenuItem[];
  onClose: () => void;
}) {
  const { colors, cssVars, ui } = useAppTheme();
  const { height } = useWindowDimensions();
  const open = anchor !== null;
  const pending = useRef<(() => void) | null>(null);
  const flush = useCallback(() => {
    const run = pending.current;
    pending.current = null;
    run?.();
  }, []);
  // iOS reports the end of the dismissal through onDismiss; the others have no such event.
  useEffect(() => {
    if (!open && Platform.OS !== "ios") flush();
  }, [open, flush]);

  return (
    <Modal
      transparent
      animationType="fade"
      visible={open}
      onRequestClose={onClose}
      onDismiss={flush}
      // One origin with measureInWindow on Android.
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* On web the Modal is portalled outside ThemeProvider, so re-apply the colour variables. */}
      <View className="flex-1" style={cssVars}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          onPress={onClose}
          className="absolute inset-0"
        />
        {anchor ? (
          <View
            className="absolute min-w-44 rounded-2xl border border-border bg-card p-1"
            style={{
              left: Math.max(anchor.x, 8),
              bottom: Math.max(height - anchor.y + 8, 8),
              boxShadow: shadowStyle(colors.shadow, {
                y: 4,
                blur: 16,
                opacity: 0.25,
              }),
            }}
          >
            {items.map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ disabled: !!item.disabled }}
                disabled={item.disabled}
                onPress={() => {
                  pending.current = item.onPress;
                  onClose();
                }}
                className={`min-h-11 flex-row items-center gap-3 rounded-xl px-3 active:opacity-80 ${
                  item.disabled ? "opacity-40" : ""
                }`}
              >
                <MaterialCommunityIcons
                  name={item.icon}
                  size={ui(22)}
                  color={colors.primary}
                />
                <Text className="text-button font-bold text-ink">
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
