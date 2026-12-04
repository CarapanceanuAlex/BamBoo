import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BambooCanopy, decorativeA11y, SumiBackdrop } from "./Decor";

// Space between the status bar and every screen's content.
const shellTopSpacer = 42;

// Scenes start at the very top of the screen, so each one reserves the status bar and spacer itself.
// That keeps the top strip part of the scene: it slides with the screen instead of jumping after a swipe-back.
export function useSceneTop() {
  return useSafeAreaInsets().top + shellTopSpacer;
}

type PushedSceneProps = {
  children: React.ReactNode;
  // Calmer surface behind chat messages, top strip included.
  dimmed?: boolean;
  canopy?: boolean;
};

// Opaque scene for stack-pushed screens: covers the screen underneath once on top, while that
// screen stays visible during the slide / swipe-back.
export function PushedScene({ children, dimmed, canopy }: PushedSceneProps) {
  const sceneTop = useSceneTop();
  return (
    <View className="flex-1 overflow-hidden bg-background">
      <SumiBackdrop />
      {dimmed && (
        <View
          pointerEvents="none"
          {...decorativeA11y}
          className="absolute inset-0 bg-background opacity-75"
        />
      )}
      <View className="flex-1" style={{ paddingTop: sceneTop }}>
        {children}
      </View>
      {canopy && <BambooCanopy />}
    </View>
  );
}
