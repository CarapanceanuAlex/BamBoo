import { useState } from "react";
import { Text } from "react-native";

import { AppModal } from "./AppModal";
import { BlockModal, ReportModal } from "./ReportBlockModals";

type ChatOptionsModalProps = {
  visible: boolean;
  name: string;
  // Red pandas are impostors; reporting one as such shows a confirmation.
  impostor?: boolean;
  onClose: () => void;
  // Left out where the action makes no sense, e.g. no Unmatch on a profile.
  onViewProfile?: () => void;
  onUnmatch?: () => void;
  onReport: (reason: string) => void;
  onBlock: () => void;
};

export function ChatOptionsModal({
  visible,
  name,
  impostor,
  onClose,
  onViewProfile,
  onUnmatch,
  onReport,
  onBlock,
}: ChatOptionsModalProps) {
  const [step, setStep] = useState<"unmatch" | "report" | "block" | null>(null);

  // Every exit goes through here so the modal reopens on the options step.
  const done = (action: () => void) => () => {
    setStep(null);
    action();
  };
  const close = done(onClose);

  if (step === "report") {
    return (
      <ReportModal
        visible={visible}
        name={name}
        impostor={impostor}
        onClose={close}
        onSubmit={(reason) => done(() => onReport(reason))()}
      />
    );
  }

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
        <Text className="text-[15px] text-ink">
          Unmatch {name}? This can&apos;t be undone.
        </Text>
      </AppModal>
    );
  }

  const [primary, secondary, ...extra] = [
    ...(onViewProfile
      ? [{ label: "View profile", onPress: done(onViewProfile) }]
      : []),
    ...(onUnmatch
      ? [{ label: "Unmatch", onPress: () => setStep("unmatch") }]
      : []),
    { label: "Report", onPress: () => setStep("report") },
    { label: "Block", onPress: () => setStep("block") },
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
