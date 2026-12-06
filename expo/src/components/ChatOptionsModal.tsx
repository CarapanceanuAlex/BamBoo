import { useState } from "react";
import { Text } from "react-native";

import { AppModal } from "./AppModal";
import { BlockModal } from "./ReportBlockModals";

type ChatOptionsModalProps = {
  visible: boolean;
  name: string;
  onClose: () => void;
  // Left out where the action makes no sense, e.g. no Unmatch on a profile.
  onViewProfile?: () => void;
  onUnmatch?: () => void;
  // Opens the report flow (a full screen), so the menu only closes.
  onReport: () => void;
  onBlock: () => void;
};

export function ChatOptionsModal({
  visible,
  name,
  onClose,
  onViewProfile,
  onUnmatch,
  onReport,
  onBlock,
}: ChatOptionsModalProps) {
  const [step, setStep] = useState<"unmatch" | "block" | null>(null);

  // Every exit goes through here so the modal reopens on the options step.
  const done = (action: () => void) => () => {
    setStep(null);
    action();
  };
  const close = done(onClose);

  if (step === "block") {
    return (
      <BlockModal
        visible={visible}
        name={name}
        onClose={close}
        onConfirm={done(onBlock)}
      />
    );
  }

  if (step === "unmatch" && onUnmatch) {
    return (
      <AppModal
        visible={visible}
        onClose={close}
        title={`Unmatch ${name}?`}
        primaryAction={{ label: "Unmatch", onPress: done(onUnmatch) }}
        secondaryAction={{ label: "Cancel", onPress: close }}
      >
        <Text className="text-body text-ink">
          Unmatch {name}? This can&apos;t be undone.
        </Text>
      </AppModal>
    );
  }

  const [primary, secondary, ...extra] = [
    ...(onViewProfile
      ? [
          {
            label: "View profile",
            icon: "account-outline" as const,
            onPress: done(onViewProfile),
          },
        ]
      : []),
    ...(onUnmatch
      ? [
          {
            label: "Unmatch",
            icon: "heart-broken-outline" as const,
            onPress: () => setStep("unmatch"),
          },
        ]
      : []),
    {
      label: "Report",
      // Red for the safety actions so they stand apart from the everyday ones.
      variant: "danger" as const,
      icon: "flag-outline" as const,
      // Close first: the report page is pushed on top, and a web modal would stay above it.
      onPress: done(() => {
        onClose();
        onReport();
      }),
    },
    {
      label: "Block",
      variant: "danger" as const,
      icon: "cancel" as const,
      onPress: () => setStep("block"),
    },
  ];

  return (
    <AppModal
      visible={visible}
      onClose={close}
      title={name}
      primaryAction={primary}
      secondaryAction={secondary}
      extraActions={extra}
    />
  );
}
