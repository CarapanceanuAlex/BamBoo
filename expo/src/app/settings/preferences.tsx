import { useRouter } from "expo-router";
import { useState } from "react";

import { userMessage } from "../../api";
import { Button } from "../../components/Button";
import { FieldError } from "../../components/FieldError";
import { PreferencesFields } from "../../components/PreferencesFields";
import { SettingsScreen } from "../../components/SettingsScreen";
import { defaultFilters } from "../../filters";
import { useSettings, type ReadySettings } from "../../state/settings";

function PreferencesBody({ settings }: { settings: ReadySettings }) {
  const router = useRouter();
  const [draft, setDraft] = useState(settings.preferences);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setError("");
    setSaving(true);
    try {
      await settings.updatePreferences(draft);
      router.back();
    } catch (e) {
      setError(userMessage(e, "Could not save."));
      setSaving(false);
    }
  };

  return (
    <>
      <PreferencesFields
        value={draft}
        onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
      />
      {error ? <FieldError>{error}</FieldError> : null}
      <Button label="Save" loading={saving} onPress={save} />
      <Button
        variant="secondary"
        label="Reset"
        onPress={() => setDraft(defaultFilters)}
      />
    </>
  );
}

export default function PreferencesScreen() {
  const settings = useSettings();
  return (
    <SettingsScreen
      title="Discovery"
      status={settings.status}
      onRetry={settings.reload}
    >
      {settings.status === "ready" ? (
        <PreferencesBody settings={settings} />
      ) : null}
    </SettingsScreen>
  );
}
