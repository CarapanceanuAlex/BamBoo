import { Tabs } from "expo-router";

import { BottomNav } from "../../components/BottomNav";
import { FocusedScene } from "../../components/FocusedScene";
import { TabSwipe } from "../../components/TabSwipe";
import { BambooFlyProvider } from "../../state/bambooFly";

// Without this, Expo Router sorts tabs by name and Android back lands on Bamboon instead of Discover.
export const unstable_settings = { initialRouteName: "discover" };

export default function TabsLayout() {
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
            // A tap switches tabs instantly, like Instagram, Tinder and TikTok; only a swipe moves the pages.
            animation: "none",
            sceneStyle: { backgroundColor: "transparent" },
          }}
        >
          <Tabs.Screen name="discover" />
          <Tabs.Screen name="matches" />
          <Tabs.Screen name="bamboon" />
          <Tabs.Screen name="shop" />
          <Tabs.Screen name="account" />
        </Tabs>
      </TabSwipe>
    </BambooFlyProvider>
  );
}
