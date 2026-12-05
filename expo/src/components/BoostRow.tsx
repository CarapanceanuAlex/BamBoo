import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { userMessage } from "../api";
import { useSubscription } from "../state/subscription";
import { boostPhase, formatCountdown } from "../tiers";
import { Button } from "./Button";
import { FieldError } from "./FieldError";

// Premium: start the weekly boost (demo: only the times are stored) and watch its countdown.
export function BoostRow() {
  const { subscription, startBoost } = useSubscription();
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!subscription) return null;
  const { phase, msLeft } = boostPhase(subscription.boost, now);

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      await startBoost();
      setNow(new Date());
    } catch (e) {
      setError(userMessage(e, "Could not start your boost."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-2">
      <Text className="text-body font-extrabold text-ink">Weekly boost</Text>
      <Text className="text-caption text-muted">
        {phase === "active"
          ? `You are shown first to others for ${formatCountdown(msLeft)} more.`
          : phase === "cooldown"
            ? `Next boost in ${formatCountdown(msLeft)}.`
            : "Be shown first to others for 30 minutes."}
      </Text>
      {phase === "ready" ? (
        <Button
          variant="gold"
          icon="rocket-launch"
          label="Boost now"
          loading={busy}
          onPress={() => void start()}
          className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
        />
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </View>
  );
}
