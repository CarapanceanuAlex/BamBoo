import { useState } from "react";
import { Linking, Platform, Text } from "react-native";

import { userMessage } from "../../api";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { FieldError } from "../../components/FieldError";
import { SettingsScreen } from "../../components/SettingsScreen";
import { ToggleRow } from "../../components/ToggleRow";
import { useNotifications } from "../../state/notifications";
import { useSettings, type ReadySettings } from "../../state/settings";
import type { NotificationSettings } from "../../types";

const rows: { key: keyof NotificationSettings; label: string }[] = [
  { key: "newMatches", label: "New matches" },
  { key: "messages", label: "Messages" },
  { key: "superLikes", label: "Super-likes" },
  { key: "earnings", label: "Earnings" },
];

// What this device allows, and the way to change it: a button to ask, or the system settings once it was refused.
function PermissionNote() {
  const { permission, requestPermission } = useNotifications();
  if (permission === null || permission === "unsupported") return null;
  if (permission === "granted") {
    return (
      <Text className="text-caption text-muted">
        Notifications are on for this device.
      </Text>
    );
  }
  if (permission === "denied") {
    return Platform.OS === "web" ? (
      <Text className="text-caption text-muted">
        Notifications are blocked. Allow them for this site in your browser
        settings.
      </Text>
    ) : (
      <>
        <Text className="text-caption text-muted">
          Notifications are blocked for BamBoo on this device.
        </Text>
        <Button
          variant="secondary"
          icon="cog-outline"
          label="Open settings"
          onPress={() => void Linking.openSettings()}
        />
      </>
    );
  }
  return (
    <Button
      icon="bell-outline"
      label="Allow notifications"
      onPress={() => void requestPermission()}
    />
  );
}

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
        Matches, messages, super-likes and earnings show up as a banner while
        BamBoo is open, and as a system notification when it is not. Your
        choices apply to both.
      </Text>
      <PermissionNote />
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
