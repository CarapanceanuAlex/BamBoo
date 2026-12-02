import { useState } from "react";
import { Text } from "react-native";

import { AppModal } from "./AppModal";

type ChatOptionsModalProps = {
  visible: boolean;
  name: string;
  onClose: () => void;
  onViewProfile: () => void;
  onUnmatch: () => void;
};

export function ChatOptionsModal({
  visible,
  name,
  onClose,
  onViewProfile,
  onUnmatch,
}: ChatOptionsModalProps) {
  const [confirming, setConfirming] = useState(false);

  // Every exit goes through here so the modal reopens on the options step.
  const done = (action: () => void) => () => {
    setConfirming(false);
    action();
  };
  const close = done(onClose);

  if (confirming) {
    return (
      <AppModal
        visible={visible}
        onClose={close}
        title={`Unmatch ${name}?`}
        primaryAction={{ label: "Unmatch", onPress: done(onUnmatch) }}
        secondaryAction={{ label: "Cancel", onPress: close }}
      >
        <Text className="text-[15px] text-ink">
          Unmatch {name}? This can&apos;t be undone.
        </Text>
      </AppModal>
    );
  }

  return (
    <AppModal
      visible={visible}
      onClose={close}
      title={name}
      primaryAction={{ label: "View profile", onPress: done(onViewProfile) }}
      secondaryAction={{ label: "Unmatch", onPress: () => setConfirming(true) }}
    />
  );
}
