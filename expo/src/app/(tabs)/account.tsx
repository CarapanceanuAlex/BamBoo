import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { userMessage } from "../../api";
import { Button } from "../../components/Button";
import { EmojiText } from "../../components/EmojiText";
import { PandaAvatar } from "../../components/PandaAvatar";
import { FieldError } from "../../components/FieldError";
import { useSession } from "../../state/session";
import { STATUS_MAX_LENGTH, useMyStatus } from "../../state/status";
import { shadowStyle, useAppTheme } from "../../theme";
import { timeAgo } from "../../time";
import type { ThemeMode } from "../../types";
import { useBottomNavHeight } from "../../components/BottomNav";

// Shadows stay on style: no Tailwind class maps to this exact shadow.
const sectionShadow = { y: 5, blur: 9, opacity: 0.1 };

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
  const router = useRouter();
  const { colors, themeMode, setThemeMode } = useAppTheme();
  const { user, logOut } = useSession();
  const profile = user?.profile;
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const { myStatus, setMyStatus } = useMyStatus();
  const [draft, setDraft] = useState(myStatus?.text ?? "");
  // Web has no focus ring on inputs (global.css), so the pill border shows focus instead.
  const [focused, setFocused] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const unchanged = draft.trim() === (myStatus?.text ?? "");

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="px-6 gap-[18px]"
      contentContainerStyle={{ paddingBottom: navHeight + 24 }}
    >
      {profile ? (
        <View
          className="mt-3 gap-3 rounded-[7px] border-2 border-primary bg-card p-[17px]"
          style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
        >
          <View className="flex-row items-center gap-3">
            <PandaAvatar panda={profile} size={64} />
            <View className="min-w-0 flex-1">
              <Text
                numberOfLines={1}
                className="text-[18px] font-extrabold text-ink"
              >
                {profile.name}, {profile.age}
              </Text>
              <Text numberOfLines={1} className="text-[13px] text-muted">
                {user.email}
              </Text>
            </View>
          </View>
          <Button
            variant="secondary"
            icon="pencil"
            label="Edit profile"
            onPress={() =>
              router.push({ pathname: "/profile-setup", params: { edit: "1" } })
            }
            className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
          />
        </View>
      ) : null}

      <View
        className="gap-3 rounded-[7px] border-2 border-primary bg-card p-[17px]"
        style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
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
        style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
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

      <Button
        variant="secondary"
        icon="logout"
        label="Log out"
        onPress={async () => {
          setLogoutError("");
          try {
            // The route guards send the user back to the landing.
            await logOut();
          } catch (e) {
            setLogoutError(userMessage(e));
          }
        }}
        className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
      />
      {logoutError ? <FieldError>{logoutError}</FieldError> : null}
    </ScrollView>
  );
}
