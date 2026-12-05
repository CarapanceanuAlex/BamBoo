import { Tabs } from "expo-router";

import { BottomNav } from "../../components/BottomNav";
import { FocusedScene } from "../../components/FocusedScene";
import { BambooFlyProvider } from "../../state/bambooFly";

// Without this, Expo Router sorts tabs by name and Android back lands on Mood instead of Discover.
export const unstable_settings = { initialRouteName: "discover" };

export default function TabsLayout() {
  return (
    <BambooFlyProvider>
      <Tabs
        tabBar={(props) => <BottomNav {...props} />}
        screenLayout={({ children }) => <FocusedScene>{children}</FocusedScene>}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: "transparent" },
        }}
      >
        <Tabs.Screen name="discover" />
        <Tabs.Screen name="matches" />
        <Tabs.Screen name="mood" />
        <Tabs.Screen name="shop" />
        <Tabs.Screen name="account" />
      </Tabs>
    </BambooFlyProvider>
  );
}
