import { useState } from "react";
import { Text, View } from "react-native";

import { userMessage } from "../../api";
import { AppModal } from "../../components/AppModal";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { EmptyState } from "../../components/EmptyState";
import { FieldError } from "../../components/FieldError";
import { PandaAvatar } from "../../components/PandaAvatar";
import { SettingsScreen } from "../../components/SettingsScreen";
import { getPandaById } from "../../data";
import { useMatches } from "../../state/matches";
import type { Panda } from "../../types";

export default function BlockedScreen() {
  const { status, reload, blockedPandaIds, unblockPanda } = useMatches();
  const [target, setTarget] = useState<Panda | null>(null);
  const [error, setError] = useState("");
  const blocked = [...blockedPandaIds]
    .map(getPandaById)
    .filter((p) => p !== undefined);

  const confirm = async () => {
    const panda = target;
    setTarget(null);
    if (!panda) return;
    setError("");
    try {
      await unblockPanda(panda.id);
    } catch (e) {
      setError(userMessage(e, "Could not unblock."));
    }
  };

  return (
    <SettingsScreen title="Blocked users" status={status} onRetry={reload}>
      {blocked.length === 0 ? (
        <EmptyState
          emoji="happy"
          title="No one is blocked"
          message="Pandas you block show up here."
        />
      ) : (
        blocked.map((panda) => (
          <Card
            key={panda.id}
            className="flex-row items-center gap-3 rounded-[7px] p-3"
          >
            <PandaAvatar panda={panda} size={44} />
            <Text
              numberOfLines={1}
              className="min-w-0 flex-1 text-[16px] font-bold text-ink"
            >
              {panda.name}
            </Text>
            <View>
              <Button
                variant="secondary"
                label="Unblock"
                onPress={() => setTarget(panda)}
                className="min-h-[44px] flex-row items-center justify-center px-4 py-2"
              />
            </View>
          </Card>
        ))
      )}
      {error ? <FieldError>{error}</FieldError> : null}
      <AppModal
        visible={target !== null}
        onClose={() => setTarget(null)}
        title={`Unblock ${target?.name ?? ""}?`}
        primaryAction={{ label: "Unblock", onPress: () => void confirm() }}
        secondaryAction={{ label: "Cancel", onPress: () => setTarget(null) }}
      >
        <Text className="text-[15px] text-ink">
          {target?.name} can show up in Discover again. Your old match and chat
          stay deleted.
        </Text>
      </AppModal>
    </SettingsScreen>
  );
}
