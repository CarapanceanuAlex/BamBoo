import { Text } from "react-native";

import { AppModal } from "./AppModal";

type ModalProps = { visible: boolean; name: string; onClose: () => void };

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
      <Text className="text-body text-ink">
        {name} will be removed from your matches and chats and you won&apos;t
        see each other again.
      </Text>
    </AppModal>
  );
}
