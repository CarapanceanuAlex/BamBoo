import { useSafeAreaInsets } from "react-native-safe-area-context";
import { View } from "react-native";

import { SumiBackdrop } from "./Decor";

// Must match the spacer above the navigator in app/_layout.tsx.
export const shellTopSpacer = 42;

// Opaque scene for stack-pushed screens: covers the tabs underneath once on top, while the tabs
// stay visible during the slide / swipe-back. Its backdrop is offset to line up with the shell's.
export function PushedScene({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 overflow-hidden bg-background">
      <SumiBackdrop offsetTop={insets.top + shellTopSpacer} />
      {children}
    </View>
  );
}
