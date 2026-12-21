import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { userMessage } from "../../api";
import { AppModal } from "../../components/AppModal";
import { BambooCounter } from "../../components/BambooCounter";
import { BoostRow } from "../../components/BoostRow";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { TierBadge } from "../../components/Decor";
import { EmojiText } from "../../components/EmojiText";
import { PandaAvatar } from "../../components/PandaAvatar";
import { PandaCard } from "../../components/PandaCard";
import { FieldError } from "../../components/FieldError";
import { MenuRow } from "../../components/MenuRow";
import { TextField } from "../../components/TextField";
import { useSession } from "../../state/session";
import { STATUS_MAX_LENGTH, useMyStatus } from "../../state/status";
import { useSubscription } from "../../state/subscription";
import { formatPrice, tierHasPerk, tiers } from "../../tiers";
import { shadowStyle, useAppTheme } from "../../theme";
import { timeAgo } from "../../time";
import { scaleSteps, type ScaleValue } from "../../scale";
import type { ThemeMode } from "../../types";
import { useBottomNavHeight } from "../../components/BottomNav";
import { useScrollUnderTop } from "../../components/PushedScene";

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

// Typed into the delete-account modal to enable its button.
const DELETE_WORD = "DELETE";

// A titled card; sections keep the same look.
// `bare`: no card around the content, for content that is a card itself.
function Section({
  title,
  bare = false,
  children,
}: {
  title: string;
  bare?: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <View className="gap-2">
      <Text className="text-label font-bold text-muted">{title}</Text>
      {bare ? (
        children
      ) : (
        <View
          className="gap-3 rounded-[7px] border-2 border-primary bg-card p-[17px]"
          style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
        >
          {children}
        </View>
      )}
    </View>
  );
}

// Four steps in two rows of two, so "Extra large" is never cut off.
function ScalePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: ScaleValue;
  onChange: (value: ScaleValue) => void;
}) {
  return (
    <View className="gap-2">
      <Text className="text-label font-bold text-ink">{label}</Text>
      <View accessibilityRole="radiogroup" className="gap-2">
        {[scaleSteps.slice(0, 2), scaleSteps.slice(2)].map((row) => (
          <View key={row[0].value} className="flex-row gap-2">
            {row.map((step) => (
              <Chip
                key={step.value}
                fill
                role="radio"
                label={step.label}
                selected={value === step.value}
                onPress={() => onChange(step.value)}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

export default function AccountScreen() {
  const router = useRouter();
  const {
    colors,
    themeMode,
    setThemeMode,
    textScale,
    uiScale,
    setTextScale,
    setUiScale,
  } = useAppTheme();
  const { user, logOut, deleteAccount } = useSession();
  const profile = user?.profile;
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const scrollTop = useScrollUnderTop();
  const { myStatus, setMyStatus } = useMyStatus();
  const { tier, status: planStatus } = useSubscription();
  const premium = tierHasPerk(tier, "goldSeal");
  const [draft, setDraft] = useState(myStatus?.text ?? "");
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState("");
  // The note loads after the screen mounts, and a save may trim it: keep the field in step.
  const [shownStatus, setShownStatus] = useState(myStatus);
  if (shownStatus !== myStatus) {
    setShownStatus(myStatus);
    setDraft(myStatus?.text ?? "");
  }
  // Web has no focus ring on inputs (global.css), so the pill border shows focus instead.
  const [focused, setFocused] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const unchanged = draft.trim() === (myStatus?.text ?? "");

  const saveNote = async (text: string) => {
    setNoteSaving(true);
    setNoteError("");
    try {
      await setMyStatus(text);
    } catch (e) {
      setNoteError(userMessage(e, "Could not save your note."));
    } finally {
      setNoteSaving(false);
    }
  };

  const closeDelete = () => {
    setDeleteOpen(false);
    setDeleteConfirm("");
    setDeleteError("");
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      // The route guards send the user back to the welcome screen.
      await deleteAccount();
    } catch (e) {
      setDeleteError(userMessage(e, "Could not delete your account."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ScrollView
      {...scrollTop.scrollProps}
      className="flex-1"
      contentContainerClassName="px-6 pt-3 gap-[18px]"
      contentContainerStyle={{
        paddingTop: scrollTop.pad(12),
        paddingBottom: navHeight + 24,
      }}
    >
      <View className="-mb-1 flex-row justify-start">
        <BambooCounter />
      </View>

      {profile ? (
        <Section title="Profile">
          <View className="flex-row items-center gap-3">
            <PandaAvatar panda={profile} size={64} />
            <View className="min-w-0 flex-1">
              <View className="flex-row items-center gap-2">
                <Text
                  numberOfLines={1}
                  className="shrink text-lead font-extrabold text-ink"
                >
                  {profile.name}, {profile.age}
                </Text>
                {/* Others see this seal next to your name. */}
                <TierBadge tier={tier} size="sm" />
              </View>
              <Text numberOfLines={1} className="text-caption text-muted">
                {profile.location}
              </Text>
              <Text numberOfLines={1} className="text-caption text-muted">
                {user.email}
              </Text>
            </View>
          </View>
          <Text numberOfLines={2} className="text-label text-ink">
            {profile.bio}
          </Text>
          <Button
            variant="secondary"
            icon="pencil"
            label="Edit profile"
            onPress={() =>
              router.push({
                pathname: "/profile-setup",
                params: { edit: "1" },
              })
            }
            className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
          />
        </Section>
      ) : null}

      {profile ? (
        <Section title="How others see you" bare>
          {/* PandaCard fills its parent, so the preview gets a fixed height. */}
          <View className="h-[340px]">
            <PandaCard
              preview
              bioLines={2}
              panda={{
                ...profile,
                id: "me",
                kind: "user",
                distanceKm: 0,
                tier,
              }}
            />
          </View>
        </Section>
      ) : null}

      <Section title="Your note">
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
            className="py-2 text-body text-ink"
          />
        </View>
        <Text className="text-right text-meta text-muted">
          {draft.length}/{STATUS_MAX_LENGTH}
        </Text>
        {myStatus ? (
          <View className="gap-1">
            <EmojiText text={myStatus.text} className="text-label text-ink" />
            <Text className="text-meta text-muted">
              updated {timeAgo(myStatus.updatedAt)}
            </Text>
          </View>
        ) : null}
        {noteError ? <FieldError>{noteError}</FieldError> : null}
        <View className="flex-row items-center gap-3">
          <Button
            label="Save"
            disabled={unchanged}
            loading={noteSaving}
            onPress={() => saveNote(draft)}
            className="min-h-[44px] flex-1 flex-row items-center justify-center py-2"
          />
          {myStatus ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear note"
              disabled={noteSaving}
              className="min-h-[44px] justify-center px-3 active:opacity-80"
              onPress={() => saveNote("")}
            >
              <Text className="text-label font-bold text-primary">Clear</Text>
            </Pressable>
          ) : null}
        </View>
      </Section>

      <Section title="Settings">
        <MenuRow
          icon="account-cog-outline"
          label="Account details"
          onPress={() => router.push("/settings/account")}
        />
        <MenuRow
          icon="cash-multiple"
          label="Creator earnings"
          onPress={() => router.push("/earnings")}
        />
        <MenuRow
          icon="tune-variant"
          label="Discovery preferences"
          onPress={() => router.push("/settings/preferences")}
        />
        <MenuRow
          icon="bell-outline"
          label="Notifications"
          onPress={() => router.push("/settings/notifications")}
        />
        <MenuRow
          icon="shield-lock-outline"
          label="Privacy & safety"
          onPress={() => router.push("/settings/privacy")}
        />
      </Section>

      <Section title="Appearance">
        <View accessibilityRole="radiogroup" className="flex-row gap-2">
          {themeOptions.map((option) => {
            const selected = themeMode === option.mode;
            return (
              <Chip
                key={option.mode}
                fill
                role="radio"
                label={option.label}
                icon={option.icon}
                selected={selected}
                onPress={() => setThemeMode(option.mode)}
              />
            );
          })}
        </View>
        <ScalePicker
          label="Text size"
          value={textScale}
          onChange={setTextScale}
        />
        <ScalePicker label="UI size" value={uiScale} onChange={setUiScale} />
      </Section>

      {planStatus === "ready" ? (
        <Section title="Bamboo+">
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 text-lead font-extrabold text-ink">
              {tiers[tier].name}
            </Text>
            <TierBadge tier={tier} />
            <Text className="text-label text-muted">{formatPrice(tier)}</Text>
          </View>
          <Text className="text-caption text-muted">
            {tier === "free"
              ? "Unlimited likes, see who liked you and no ads from €4.99/month. Test mode: no real payment."
              : "Thank you for supporting BamBoo. Test mode: no real payment."}
          </Text>
          <Button
            variant={tier === "free" ? "primary" : "secondary"}
            icon="star-four-points"
            label={tier === "free" ? "Upgrade" : "Manage subscription"}
            onPress={() =>
              router.push(
                tier === "free" ? "/paywall" : "/settings/subscription",
              )
            }
            className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
          />
          {premium ? <BoostRow /> : null}
        </Section>
      ) : null}

      <Button
        variant="secondary"
        icon="logout"
        label="Log out"
        onPress={async () => {
          setLogoutError("");
          try {
            // The route guards send the user back to the welcome screen.
            await logOut();
          } catch (e) {
            setLogoutError(userMessage(e));
          }
        }}
        className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
      />
      {logoutError ? <FieldError>{logoutError}</FieldError> : null}
      {/* Same size as Log out, outlined in red: easy to find, still clearly separate from everyday actions. */}
      <Button
        variant="danger"
        icon="delete-outline"
        label="Delete account"
        onPress={() => setDeleteOpen(true)}
        className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
      />
      <Text className="text-center text-caption text-muted">
        {["BamBoo", Constants.expoConfig?.version, "· Expo edition"]
          .filter(Boolean)
          .join(" ")}
      </Text>

      <AppModal
        visible={deleteOpen}
        onClose={closeDelete}
        title="Delete your account?"
        primaryAction={{
          label: "Delete my account",
          onPress: () => void confirmDelete(),
          disabled: deleteConfirm !== DELETE_WORD,
          loading: deleting,
        }}
        secondaryAction={{ label: "Cancel", onPress: closeDelete }}
      >
        <View className="gap-3">
          <Text className="text-body text-ink">
            This is permanent. Your profile, photos, matches and chats are
            deleted and cannot be restored.
          </Text>
          <TextField
            label={`Type ${DELETE_WORD} to confirm`}
            value={deleteConfirm}
            onChangeText={setDeleteConfirm}
            autoCapitalize="characters"
          />
          {deleteError ? <FieldError>{deleteError}</FieldError> : null}
        </View>
      </AppModal>
    </ScrollView>
  );
}
