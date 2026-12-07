import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";

import {
  giftAmount,
  giftKinds,
  giftLabel,
  giftNames,
  MAX_GIFT_COUNT,
} from "../gifts";
import { useWallet } from "../state/wallet";
import { useAppTheme } from "../theme";
import type { Gift, GiftKind } from "../types";
import { Button } from "./Button";
import { CurrencyIcon } from "./Decor";
import { Slider } from "./Slider";

// Pick an item, choose how many with the slider, then send that many from the sender's wallet.
export function GiftTray({
  onGift,
  onLeave,
  actionVerb = "Send",
}: {
  onGift: (gift: Gift) => void;
  // Called before "Get more in the Shop" navigates, for a host (a sheet) that must get out of the way.
  onLeave?: () => void;
  // The button reads "<verb> N bamboo" ("Add" when the gift only joins a draft).
  actionVerb?: string;
}) {
  const router = useRouter();
  const { ui } = useAppTheme();
  const { wallet } = useWallet();
  const [selected, setSelected] = useState<GiftKind | null>(null);
  const [picked, setPicked] = useState(1);
  const owned: Record<GiftKind, number> = {
    bamboo: wallet?.bamboo ?? 0,
    lantern: wallet?.lanterns ?? 0,
    flute: wallet?.flutes ?? 0,
  };
  const max = selected ? Math.min(owned[selected], MAX_GIFT_COUNT) : 0;
  // Clamped at render so a wallet refresh that lowers the stock never sends too many.
  const count = Math.max(1, Math.min(picked, max));

  return (
    <View className="gap-3 border-b border-border px-[18px] py-3">
      <Text className="text-label font-bold text-ink">Send a gift</Text>
      <View className="flex-row gap-2">
        {giftKinds.map((kind) => {
          const empty = owned[kind] < 1;
          const on = selected === kind;
          return (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={`${giftLabel(kind)}. You have ${owned[kind]}`}
              accessibilityState={{ disabled: empty, selected: on }}
              disabled={empty}
              onPress={() => {
                setSelected(kind);
                setPicked(1);
              }}
              className={`flex-1 items-center gap-1 rounded-2xl border bg-background px-2 py-3 active:opacity-80 ${
                on ? "border-primary" : "border-border"
              } ${empty ? "opacity-40" : ""}`}
            >
              <CurrencyIcon kind={kind} size={ui(44)} />
              <Text className="text-label font-bold text-ink">
                {giftLabel(kind)}
              </Text>
              <Text className="text-caption text-muted">
                You have {owned[kind]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {selected ? (
        <>
          <View className="flex-row items-center justify-between">
            <Text className="text-label font-bold text-ink">How many?</Text>
            <Text className="text-label font-bold text-ink">{count}</Text>
          </View>
          <View className="flex-row items-center gap-3">
            <Text className="text-caption text-muted">1</Text>
            <View className="flex-1">
              <Slider
                value={count}
                min={1}
                max={Math.max(max, 1)}
                onChange={setPicked}
                disabled={max <= 1}
                accessibilityLabel={`How many ${giftNames[selected].many} to send`}
              />
            </View>
            <Text className="text-caption text-muted">{Math.max(max, 1)}</Text>
          </View>
          <Button
            label={`${actionVerb} ${giftAmount({ kind: selected, count })}`}
            disabled={max < 1}
            onPress={() => onGift({ kind: selected, count })}
          />
        </>
      ) : null}
      <Button
        label="Get more in the Shop"
        variant="secondary"
        icon="store"
        onPress={() => {
          onLeave?.();
          router.push("/shop");
        }}
      />
    </View>
  );
}
