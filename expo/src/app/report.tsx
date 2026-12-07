import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  SlideInLeft,
  SlideInRight,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { userMessage } from "../api";
import { BlockModal } from "../components/ReportBlockModals";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { FieldError } from "../components/FieldError";
import { TextField } from "../components/TextField";
import { getPandaById, isImpostor } from "../data";
import {
  categoryLabel,
  impostorReason,
  maxReportDetails,
  reasonsByCategory,
  reportCategories,
  type ReportCategory,
} from "../reports";
import { useMatches } from "../state/matches";
import { useAppTheme } from "../theme";

const stepLabels = ["Reason", "Details", "Submit"];
type Step = 0 | 1 | 2;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// Report flow (Reason, Details, Submit). ?id=<pandaId>&from=chat|profile; from a profile, &profileFrom=chat|discover is where that profile was opened.
export default function ReportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { colors, ui } = useAppTheme();
  const { reportPanda, blockPanda, dismissSafetyError } = useMatches();
  const params = useLocalSearchParams<{
    id?: string;
    from?: string;
    profileFrom?: string;
  }>();
  const pandaId = one(params.id);
  const from = one(params.from) === "chat" ? "chat" : "profile";
  const profileFrom = one(params.profileFrom);
  const panda = pandaId ? getPandaById(pandaId) : undefined;
  const name = panda?.name ?? "them";

  const [step, setStep] = useState<Step>(0);
  const [forward, setForward] = useState(true);
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<"caught" | "thanks" | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);

  // The impostor category has one fixed reason.
  const reason = category === "impostor" ? impostorReason : picked;

  const close = () =>
    router.canGoBack()
      ? router.back()
      : router.replace(from === "chat" ? "/matches" : "/discover");
  // The chat or profile underneath loses its panda, so leave past both.
  // A profile opened elsewhere (Discover, Bamboon, Liked you) closes with this screen, back to where it was opened.
  const navigation = useNavigation();
  const leaving = useRef(false);
  const leave = useCallback(() => {
    leaving.current = true;
    if (from === "chat" || profileFrom === "chat") {
      router.dismissTo("/matches");
      return;
    }
    // Screens under this one; a deep-linked profile may have nothing under it, and its panda is now blocked.
    const below = navigation.getState()?.index ?? 0;
    const count = from === "profile" ? 2 : 1;
    if (below >= count) router.dismiss(count);
    else router.replace("/discover");
  }, [from, profileFrom, router, navigation]);

  // Once reported, the screens underneath show a blocked panda: any way back (gesture, Android or browser
  // Back) leaves past them like Done does. While the report is in flight, back waits for it.
  useEffect(() => {
    if (!result && !busy) return;
    navigation.setOptions({ gestureEnabled: false });
    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (leaving.current) return;
      e.preventDefault();
      if (result) leave();
    });
    return () => {
      unsubscribe();
      navigation.setOptions({ gestureEnabled: true });
    };
  }, [result, busy, navigation, leave]);

  const go = (next: Step) => {
    setForward(next > step);
    setError("");
    setStep(next);
  };

  const submit = async () => {
    if (!pandaId || !reason || busy) return;
    setBusy(true);
    setError("");
    try {
      await reportPanda(pandaId, reason, details.trim() || undefined);
      setResult(
        panda && isImpostor(panda) && reason === impostorReason
          ? "caught"
          : "thanks",
      );
    } catch (e) {
      // Shown here; the Matches and Discover banner for the same failure would repeat it after Cancel.
      dismissSafetyError();
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const gutter = "px-[18px]";

  if (!panda) {
    return (
      <View className={`flex-1 justify-center ${gutter}`}>
        <EmptyState
          emoji="confused"
          title="Profile not found"
          message="This panda's profile is not available."
          action={{ label: "Close", onPress: close }}
        />
      </View>
    );
  }

  if (result) {
    return (
      <View className={`flex-1 justify-center ${gutter}`}>
        <EmptyState
          emoji={result === "caught" ? "surprised" : "happy"}
          title={result === "caught" ? "Impostor caught!" : "Thanks"}
          message={
            result === "caught"
              ? "Thanks for keeping BamBoo pandas-only."
              : "Thanks, we'll look into it."
          }
          action={{ label: "Done", onPress: leave }}
        />
      </View>
    );
  }

  const notInterested = category === "notInterested";
  const nextDisabled = step === 0 ? !category : step === 1 ? !reason : false;
  const enter = reduced
    ? FadeIn.duration(120)
    : (forward ? SlideInRight : SlideInLeft).duration(220);

  const titles = [
    "What would you like to report?",
    "What best describes it?",
    "Ready to submit?",
  ];
  const intros = [
    "We care about you and what you have to say. What you share here stays confidential.",
    category === "impostor"
      ? `We will check whether ${name} is posing as a giant panda.`
      : "Pick the one that fits best.",
    "Check your report before you send it.",
  ];

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className={`mt-3 h-11 flex-row items-center ${gutter}`}>
        <View className="w-20 items-start">
          {step > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={8}
              onPress={() => go((step - 1) as Step)}
              className="-ml-2 h-11 w-11 items-center justify-center active:opacity-80"
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={ui(26)}
                color={colors.primary}
              />
            </Pressable>
          ) : null}
        </View>
        <View className="flex-1 items-center">
          <MaterialCommunityIcons
            name="shield-alert-outline"
            size={ui(26)}
            color={colors.ink}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        </View>
        <View className="w-20 items-end">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            hitSlop={8}
            // A report in flight would block after the screen is gone.
            disabled={busy}
            onPress={close}
            className="min-h-11 justify-center active:opacity-80"
          >
            <Text className="text-button font-bold text-primary">Cancel</Text>
          </Pressable>
        </View>
      </View>

      <View
        accessible
        accessibilityLabel={`Step ${step + 1} of 3: ${stepLabels[step]}`}
        className={`mt-3 flex-row gap-2 ${gutter}`}
      >
        {stepLabels.map((label, i) => (
          <View key={label} className="flex-1 gap-1">
            <View
              className={`h-1.5 rounded-full ${i <= step ? "bg-primary" : "bg-border"}`}
            />
            <Text
              className={`text-meta ${i === step ? "font-bold text-ink" : "text-muted"}`}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>

      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName={`pb-4 pt-6 ${gutter}`}
      >
        <Animated.View key={step} entering={enter} style={{ gap: 12 }}>
          <Text
            accessibilityRole="header"
            className="text-center text-heading font-extrabold text-ink"
          >
            {titles[step]}
          </Text>
          <Text className="mb-2 text-center text-body leading-body text-muted">
            {intros[step]}
          </Text>

          {step === 0 ? (
            <>
              <View accessibilityRole="radiogroup" className="gap-3">
                {reportCategories.map((c) => (
                  <OptionRow
                    key={c.id}
                    label={c.label}
                    selected={c.id === category}
                    onPress={() => {
                      setCategory(c.id);
                      setPicked(null);
                    }}
                  />
                ))}
              </View>
              {notInterested ? (
                <Text className="text-body leading-body text-ink">
                  Blocking is enough: {name} will be removed from your matches
                  and you won&apos;t see each other again. Nothing is reported.
                </Text>
              ) : null}
            </>
          ) : null}

          {step === 1 && category ? (
            <>
              <View accessibilityRole="radiogroup" className="gap-3">
                {reasonsByCategory[category].map((r) => (
                  <OptionRow
                    key={r}
                    label={r}
                    selected={r === reason}
                    onPress={() => setPicked(r)}
                  />
                ))}
              </View>
              <View className="mt-2 gap-1">
                <TextField
                  label="More details"
                  placeholder="Tell us more (optional)"
                  multiline
                  maxLength={maxReportDetails}
                  value={details}
                  onChangeText={setDetails}
                />
                <Text
                  accessibilityLabel={`${details.length} of ${maxReportDetails} characters`}
                  className="text-right text-caption text-muted"
                >
                  {details.length}/{maxReportDetails}
                </Text>
              </View>
            </>
          ) : null}

          {step === 2 && category && reason ? (
            <>
              <Card className="gap-3 rounded-[7px] p-5">
                <Summary label="About" value={categoryLabel(category)} />
                <Summary label="Reason" value={reason} />
                {details.trim() ? (
                  <Summary label="Your note" value={details.trim()} />
                ) : null}
              </Card>
              <Text className="text-body leading-body text-ink">
                {name} will be blocked: you won&apos;t see each other again.
              </Text>
              <Text className="text-caption text-muted">
                What you share here stays confidential.
              </Text>
              {error ? <FieldError>{error}</FieldError> : null}
            </>
          ) : null}
        </Animated.View>
      </ScrollView>

      <View
        className={`gap-3 pt-2 ${gutter}`}
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        {step === 0 ? (
          <Text className="text-center text-caption text-muted">
            We won&apos;t tell {name} you reported them.
          </Text>
        ) : null}
        {step === 2 ? (
          <Button
            label="Report and block"
            icon="shield-alert-outline"
            variant="danger"
            loading={busy}
            onPress={submit}
          />
        ) : (
          <Button
            label={notInterested ? `Block ${name}` : "Next"}
            disabled={nextDisabled}
            onPress={() =>
              notInterested ? setBlockOpen(true) : go((step + 1) as Step)
            }
          />
        )}
      </View>

      <BlockModal
        visible={blockOpen}
        name={name}
        onClose={() => setBlockOpen(false)}
        onConfirm={() => {
          setBlockOpen(false);
          blockPanda(panda.id);
          leave();
        }}
      />
    </KeyboardAvoidingView>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-1">
      <Text className="text-meta font-bold text-muted">{label}</Text>
      <Text className="text-body leading-body text-ink">{value}</Text>
    </View>
  );
}

// Outlined selectable row; the radio icon says "selected" besides the colors.
function OptionRow({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, ui } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={`min-h-[56px] flex-row items-center gap-3 rounded-[7px] border-2 px-4 py-3 active:opacity-80 ${selected ? "border-primary bg-secondary" : "border-border-strong bg-card"}`}
    >
      <Text className="flex-1 text-button font-bold text-ink">{label}</Text>
      <MaterialCommunityIcons
        name={selected ? "radiobox-marked" : "radiobox-blank"}
        size={ui(24)}
        color={selected ? colors.primary : colors.muted}
      />
    </Pressable>
  );
}
