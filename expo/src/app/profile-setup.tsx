import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProfileForm } from "../components/ProfileForm";
import { ProfileSteps } from "../components/ProfileSteps";
import { useEntry, useSession } from "../state/session";

// Used twice: first-time setup in steps after sign-up, and "Edit profile" on Account (?edit=1) as one form.
export default function ProfileSetupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ edit?: string }>();
  const editing = params.edit === "1";
  const { user, saveProfile } = useSession();
  const { ready } = useEntry();

  // Setup moves on once the profile exists. An effect, not the submit handler: the tabs only
  // become reachable after the session state has re-rendered.
  useEffect(() => {
    if (!editing && ready) router.replace("/discover");
  }, [editing, ready, router]);

  return (
    // No bottom nav here, so only the safe area is reserved.
    <ScrollView
      className="flex-1 px-[18px]"
      contentContainerClassName="gap-4"
      contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <View className="mt-3 h-11 flex-row items-center">
        <Text
          accessibilityRole="header"
          className="text-[29px] font-extrabold text-ink"
        >
          {editing ? "Edit profile" : "Your panda profile"}
        </Text>
      </View>
      {editing ? null : (
        <Text className="-mt-2 text-[14px] text-muted">
          This is what other pandas see when they find you.
        </Text>
      )}
      {user?.profile && editing ? (
        <ProfileForm
          initial={user.profile}
          onSubmit={async (profile) => {
            await saveProfile(profile);
            router.back();
          }}
        />
      ) : (
        <ProfileSteps onSubmit={saveProfile} />
      )}
    </ScrollView>
  );
}
