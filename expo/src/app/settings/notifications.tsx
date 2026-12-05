import { useState } from "react";
import { Text } from "react-native";

import { userMessage } from "../../api";
import { Card } from "../../components/Card";
import { FieldError } from "../../components/FieldError";
import { SettingsScreen } from "../../components/SettingsScreen";
import { ToggleRow } from "../../components/ToggleRow";
import { useSettings, type ReadySettings } from "../../state/settings";
import type { NotificationSettings } from "../../types";

const rows: { key: keyof NotificationSettings; label: string }[] = [
  { key: "newMatches", label: "New matches" },
  { key: "messages", label: "Messages" },
  { key: "superLikes", label: "Super-likes" },
];

function NotificationsBody({ settings }: { settings: ReadySettings }) {
  const [error, setError] = useState("");
  const { notifications } = settings;

  return (
    <>
      <Card className="gap-3 rounded-[7px] p-[17px]">
        {rows.map(({ key, label }) => (
          <ToggleRow
            key={key}
            label={label}
            value={notifications[key]}
            onValueChange={(value) => {
              setError("");
              settings
                .updateNotifications({ [key]: value })
                .catch((e) => setError(userMessage(e, "Could not save.")));
            }}
          />
        ))}
      </Card>
      <Text className="text-caption text-muted">
        BamBoo does not send notifications yet. Your choices are saved for when
        it does.
      </Text>
      {error ? <FieldError>{error}</FieldError> : null}
    </>
  );
}

export default function NotificationsScreen() {
  const settings = useSettings();
  return (
    <SettingsScreen
      title="Notifications"
      status={settings.status}
      onRetry={settings.reload}
    >
      {settings.status === "ready" ? (
        <NotificationsBody settings={settings} />
      ) : null}
    </SettingsScreen>
  );
}
