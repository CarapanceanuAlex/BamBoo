import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { Button } from "../../components/Button";
import { EmojiText } from "../../components/EmojiText";
import { STATUS_MAX_LENGTH, useMyStatus } from "../../state/status";
import { useAppTheme } from "../../theme";
import { timeAgo } from "../../time";
import type { ThemeMode } from "../../types";
import { useBottomNavHeight } from "../../components/BottomNav";

// Shadows stay on style: no Tailwind class maps to this exact shadow.
const sectionShadow = {
  shadowOpacity: 0.1,
  shadowRadius: 9,
  shadowOffset: { width: 0, height: 5 },
  elevation: 2,
} as const;

const themeOptions: {
  mode: ThemeMode;
  label: string;
  icon: "theme-light-dark" | "white-balance-sunny" | "moon-waning-crescent";
}[] = [
  { mode: "system", label: "System", icon: "theme-light-dark" },
  { mode: "light", label: "Light", icon: "white-balance-sunny" },
  { mode: "dark", label: "Dark", icon: "moon-waning-crescent" },
];

export default function AccountScreen() {
  const { colors, themeMode, setThemeMode } = useAppTheme();
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const { myStatus, setMyStatus } = useMyStatus();
  const [draft, setDraft] = useState(myStatus?.text ?? "");
  // Web has no focus ring on inputs (global.css), so the pill border shows focus instead.
  const [focused, setFocused] = useState(false);
  const unchanged = draft.trim() === (myStatus?.text ?? "");

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="px-6 gap-[18px]"
      contentContainerStyle={{ paddingBottom: navHeight + 24 }}
    >
      <View>
        <Text className="mt-3 text-center text-[12px] text-muted">
          Account profiles are not connected yet.
        </Text>
      </View>

      <View
        className="gap-3 rounded-[7px] border-2 border-primary bg-card p-[17px]"
        style={[sectionShadow, { shadowColor: colors.shadow }]}
      >
        <Text className="text-[18px] font-extrabold text-ink">Your note</Text>
        <View
          className={`min-h-11 justify-center rounded-full border bg-background px-4 ${
            focused ? "border-primary" : "border-border"
          }`}
        >
          <TextInput
            accessibilityLabel="Your note"
            value={draft}
            onChangeText={setDraft}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            maxLength={STATUS_MAX_LENGTH}
            placeholder="Share a thought with your matches…"
            placeholderTextColor={colors.muted}
            returnKeyType="done"
            className="py-2 text-[15px] text-ink"
          />
        </View>
        <Text className="text-right text-[12px] text-muted">
          {draft.length}/{STATUS_MAX_LENGTH}
        </Text>
        {myStatus ? (
          <View className="gap-1">
            <EmojiText text={myStatus.text} className="text-[14px] text-ink" />
            <Text className="text-[12px] text-muted">
              updated {timeAgo(myStatus.updatedAt)}
            </Text>
          </View>
        ) : null}
        <View className="flex-row items-center gap-3">
          <Button
            label="Save"
            disabled={unchanged}
            onPress={() => setMyStatus(draft)}
            className="min-h-[44px] flex-1 flex-row items-center justify-center py-2"
          />
          {myStatus ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear note"
              className="min-h-[44px] justify-center px-3 active:opacity-80"
              onPress={() => {
                setMyStatus("");
                setDraft("");
              }}
            >
              <Text className="text-[14px] font-bold text-primary">Clear</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View
        className="gap-3 rounded-[7px] border-2 border-primary bg-card p-[17px]"
        style={[sectionShadow, { shadowColor: colors.shadow }]}
      >
        <Text className="text-[18px] font-extrabold text-ink">Appearance</Text>
        <View accessibilityRole="radiogroup" className="flex-row gap-2">
          {themeOptions.map((option) => {
            const selected = themeMode === option.mode;
            return (
              <Pressable
                key={option.mode}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ checked: selected }}
                onPress={() => setThemeMode(option.mode)}
                className={`min-h-[44px] flex-1 flex-row items-center justify-center gap-[6px] rounded-md border border-primary px-2 active:opacity-80 ${selected ? "bg-primary" : ""}`}
              >
                <MaterialCommunityIcons
                  name={option.icon}
                  size={18}
                  color={selected ? colors.onPrimary : colors.primary}
                />
                <Text
                  className={`text-[13px] font-bold ${selected ? "text-on-primary" : "text-primary"}`}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}
