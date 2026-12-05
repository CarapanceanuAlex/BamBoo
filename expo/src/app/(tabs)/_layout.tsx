import { Tabs } from "expo-router";
import { Animated, Easing } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { BottomNav } from "../../components/BottomNav";
import { FocusedScene, tabTransitionMs } from "../../components/FocusedScene";
import { TabSwipe, tabSwipeMode } from "../../components/TabSwipe";
import { BambooFlyProvider } from "../../state/bambooFly";

// Without this, Expo Router sorts tabs by name and Android back lands on Mood instead of Discover.
export const unstable_settings = { initialRouteName: "discover" };

// Like the built-in "shift", but a shorter slide: the new tab enters from the side it sits on in the nav.
// While a tab swipe runs (`tabSwipeMode` = 1) the swipe moves the scenes itself: opaque, no slide.
const shiftScene = ({
  current,
}: {
  current: { progress: Animated.Value };
}) => ({
  sceneStyle: {
    opacity: Animated.add(
      current.progress.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: [0, 1, 0],
      }),
      tabSwipeMode,
    ).interpolate({
      inputRange: [0, 1],
      outputRange: [0, 1],
      extrapolate: "clamp",
    }),
    transform: [
      {
        translateX: Animated.multiply(
          current.progress.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: [-28, 0, 28],
          }),
          tabSwipeMode.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 0],
          }),
        ),
      },
    ],
  },
});

export default function TabsLayout() {
  const reduced = useReducedMotion();
  return (
    <BambooFlyProvider>
      <TabSwipe>
        <Tabs
          tabBar={(props) => <BottomNav {...props} />}
          // Swiping reveals the neighbour tab, so every tab is mounted and attached up front.
          detachInactiveScreens={false}
          screenLayout={({ route, children }) => (
            <FocusedScene routeName={route.name}>{children}</FocusedScene>
          )}
          screenOptions={{
            headerShown: false,
            lazy: false,
            animation: reduced ? "none" : "shift",
            sceneStyleInterpolator: reduced ? undefined : shiftScene,
            transitionSpec: {
              animation: "timing",
              config: {
                duration: reduced ? 0 : tabTransitionMs,
                easing: Easing.out(Easing.cubic),
              },
            },
            sceneStyle: { backgroundColor: "transparent" },
          }}
        >
          <Tabs.Screen name="discover" />
          <Tabs.Screen name="matches" />
          <Tabs.Screen name="mood" />
          <Tabs.Screen name="shop" />
          <Tabs.Screen name="account" />
        </Tabs>
      </TabSwipe>
    </BambooFlyProvider>
  );
}
