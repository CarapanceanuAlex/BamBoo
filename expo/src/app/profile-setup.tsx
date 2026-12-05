import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useScrollUnderTop } from "../components/PushedScene";
import { ProfileForm } from "../components/ProfileForm";
import { ProfileSteps } from "../components/ProfileSteps";
import { useEntry, useSession } from "../state/session";

// Used twice: first-time setup in steps after sign-up, and "Edit profile" on Account (?edit=1) as one form.
export default function ProfileSetupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollTop = useScrollUnderTop();
  const params = useLocalSearchParams<{ edit?: string }>();
  const editing = params.edit === "1";
  const { user, saveProfile } = useSession();
  const { ready } = useEntry();

  // Setup moves on once the profile exists, through the paywall once ("Maybe later" continues to the tabs).
  // An effect, not the submit handler: the next screens only become reachable after the session state has re-rendered.
  useEffect(() => {
    if (!editing && ready) {
      // Discover first, paywall on top: any way of leaving the paywall lands on the tabs, never on setup.
      router.replace("/discover");
      router.push({ pathname: "/paywall", params: { welcome: "1" } });
    }
  }, [editing, ready, router]);

  return (
    // No bottom nav here, so only the safe area is reserved.
    <ScrollView
      {...scrollTop.scrollProps}
      className="flex-1 px-[18px]"
      contentContainerClassName="gap-4"
      contentContainerStyle={{
        paddingTop: scrollTop.pad(),
        paddingBottom: insets.bottom + 16,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <View className="mt-3 h-11 flex-row items-center">
        <Text
          accessibilityRole="header"
          className="text-title font-extrabold text-ink"
        >
          {editing ? "Edit profile" : "Your panda profile"}
        </Text>
      </View>
      {editing ? null : (
        <Text className="-mt-2 text-label text-muted">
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
