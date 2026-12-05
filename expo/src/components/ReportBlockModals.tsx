import { useState } from "react";
import { Text, View } from "react-native";

import { AppModal } from "./AppModal";
import { Chip } from "./Chip";

export const impostorReason = "Impostor (not a giant panda)";

export const reportReasons = [
  impostorReason,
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
  impostor,
  onClose,
  onSubmit,
}: ModalProps & {
  // The reported panda really is a red panda.
  impostor?: boolean;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [caught, setCaught] = useState(false);
  // Every exit clears the choice so the next report starts empty.
  const close = () => {
    setReason(null);
    setCaught(false);
    onClose();
  };
  if (caught && reason) {
    // Submitting only on Done keeps this modal up: the report blocks, which leaves the screen.
    return (
      <AppModal
        visible={visible}
        onClose={() => onSubmit(reason)}
        title="Impostor caught!"
        primaryAction={{ label: "Done", onPress: () => onSubmit(reason) }}
      >
        <Text className="text-[15px] text-ink">
          Thanks for keeping BamBoo pandas-only.
        </Text>
      </AppModal>
    );
  }
  return (
    <AppModal
      visible={visible}
      onClose={close}
      title={`Report ${name}`}
      primaryAction={{
        label: "Report and block",
        onPress: () => {
          if (!reason) return;
          if (impostor && reason === impostorReason) {
            setCaught(true);
            return;
          }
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
