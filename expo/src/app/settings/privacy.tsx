import { useRouter } from "expo-router";
import { useState } from "react";

import { userMessage } from "../../api";
import { Card } from "../../components/Card";
import { FieldError } from "../../components/FieldError";
import { MenuRow } from "../../components/MenuRow";
import { SettingsScreen } from "../../components/SettingsScreen";
import { ToggleRow } from "../../components/ToggleRow";
import { useSettings, type ReadySettings } from "../../state/settings";
import type { PrivacySettings } from "../../types";

const rows: {
  key: keyof PrivacySettings;
  label: string;
  description: string;
}[] = [
  {
    key: "showDistance",
    label: "Show my distance",
    description: "Others see how far away you are.",
  },
  {
    key: "showStatus",
    label: "Show my Notes status to matches",
    description: "Your note appears for the pandas you matched with.",
  },
  {
    key: "paused",
    label: "Pause my profile",
    description: "Hidden from Discover. You can still chat with matches.",
  },
];

function PrivacyBody({ settings }: { settings: ReadySettings }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const { privacy } = settings;

  return (
    <>
      <Card className="gap-3 rounded-[7px] p-[17px]">
        {rows.map(({ key, label, description }) => (
          <ToggleRow
            key={key}
            label={label}
            description={description}
            value={privacy[key]}
            onValueChange={(value) => {
              setError("");
              settings
                .updatePrivacy({ [key]: value })
                .catch((e) => setError(userMessage(e, "Could not save.")));
            }}
          />
        ))}
      </Card>
      {error ? <FieldError>{error}</FieldError> : null}
      <Card className="rounded-[7px] px-[17px] py-2">
        <MenuRow
          icon="account-cancel-outline"
          label="Blocked users"
          onPress={() => router.push("/settings/blocked")}
        />
      </Card>
    </>
  );
}

export default function PrivacyScreen() {
  const settings = useSettings();
  return (
    <SettingsScreen
      title="Privacy & safety"
      status={settings.status}
      onRetry={settings.reload}
    >
      {settings.status === "ready" ? <PrivacyBody settings={settings} /> : null}
    </SettingsScreen>
  );
}
