import { useIsFocused } from "expo-router";
import { View } from "react-native";

// For tabs: scenes are transparent so the backdrop shows through, and tabs really overlap
// (unfocused ones are only pushed behind via zIndex), so hide them or they show through each other.
export function FocusedScene({ children }: { children: React.ReactNode }) {
  const focused = useIsFocused();
  return (
    <View className="flex-1" style={{ display: focused ? "flex" : "none" }}>
      {children}
    </View>
  );
}
