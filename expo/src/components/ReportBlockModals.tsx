import { useState } from "react";
import { Text, View } from "react-native";

import { AppModal } from "./AppModal";
import { Chip } from "./Chip";

export const reportReasons = [
  "Fake profile",
  "Inappropriate photos",
  "Harassment",
  "Spam",
  "Other",
];

type ModalProps = { visible: boolean; name: string; onClose: () => void };

export function ReportModal({
  visible,
  name,
  onClose,
  onSubmit,
}: ModalProps & { onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState<string | null>(null);
  // Every exit clears the choice so the next report starts empty.
  const close = () => {
    setReason(null);
    onClose();
  };
  return (
    <AppModal
      visible={visible}
      onClose={close}
      title={`Report ${name}`}
      primaryAction={{
        label: "Report and block",
        onPress: () => {
          if (!reason) return;
          setReason(null);
          onSubmit(reason);
        },
      }}
      secondaryAction={{ label: "Cancel", onPress: close }}
    >
      <Text className="mb-3 text-[15px] text-ink">
        Why are you reporting {name}? They will be blocked afterwards.
      </Text>
      <View accessibilityRole="radiogroup" className="gap-2">
        {reportReasons.map((r) => (
          <Chip
            key={r}
            role="radio"
            label={r}
            selected={r === reason}
            onPress={() => setReason(r)}
          />
        ))}
      </View>
    </AppModal>
  );
}

export function BlockModal({
  visible,
  name,
  onClose,
  onConfirm,
}: ModalProps & { onConfirm: () => void }) {
  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title={`Block ${name}?`}
      primaryAction={{ label: "Block", onPress: onConfirm }}
      secondaryAction={{ label: "Cancel", onPress: onClose }}
    >
      <Text className="text-[15px] text-ink">
        {name} will be removed from your matches and chats and you won&apos;t
        see each other again.
      </Text>
    </AppModal>
  );
}
