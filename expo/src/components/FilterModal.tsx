import { useState } from "react";
import { ScrollView } from "react-native";

import { defaultFilters } from "../filters";
import type { DiscoveryPreferences } from "../types";
import { AppModal } from "./AppModal";
import { PreferencesFields } from "./PreferencesFields";

type FilterModalProps = {
  visible: boolean;
  filters: DiscoveryPreferences;
  onClose: () => void;
  onApply: (filters: DiscoveryPreferences) => void;
};

export function FilterModal({
  visible,
  filters,
  onClose,
  onApply,
}: FilterModalProps) {
  // Edits stay in a draft until Apply, so closing the sheet discards them.
  const [draft, setDraft] = useState(filters);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(filters);
  }

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title="Filters"
      primaryAction={{ label: "Apply", onPress: () => onApply(draft) }}
      secondaryAction={{
        label: "Reset",
        onPress: () => setDraft(defaultFilters),
      }}
    >
      <ScrollView style={{ maxHeight: 380 }}>
        <PreferencesFields
          value={draft}
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        />
      </ScrollView>
    </AppModal>
  );
}
