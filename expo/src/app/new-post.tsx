import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";

import { userMessage } from "../api";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { EmojiTray } from "../components/EmojiTray";
import { EmojiButton } from "../components/ComposerTools";
import { FieldError } from "../components/FieldError";
import { OptionsMenu } from "../components/OptionsMenu";
import { SettingsScreen } from "../components/SettingsScreen";
import { TextField } from "../components/TextField";
import { ToggleRow } from "../components/ToggleRow";
import { emojiStandIns, standInsToTokens, type EmojiName } from "../emojis";
import {
  COIN_PRICE_PRESETS,
  DEFAULT_COIN_PRICE,
  MAX_CAPTION_LENGTH,
  paywallFields,
} from "../moodPosts";
import { photoProblemMessage, photoSources, pickPhotos } from "../photoPick";
import { useMood } from "../state/mood";
import { tiers } from "../tiers";
import { useAppTheme } from "../theme";
import type { ChatPhoto, PaidTier } from "../types";

// New BamBOOning post: one photo, a caption, and an optional paywall (a coin price and/or a plan). Published first in the feed.
export default function NewPostScreen() {
  const router = useRouter();
  const { colors, ui } = useAppTheme();
  const { createPost } = useMood();
  const [photo, setPhoto] = useState<ChatPhoto | null>(null);
  const [caption, setCaption] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [paywalled, setPaywalled] = useState(false);
  const [coinsOn, setCoinsOn] = useState(true);
  const [price, setPrice] = useState<number>(DEFAULT_COIN_PRICE);
  const [tier, setTier] = useState<PaidTier | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number } | null>(
    null,
  );
  const area = useRef<View>(null);
  // State lags a tick behind a fast second tap; the ref blocks it.
  const picking = useRef(false);

  const fields = paywallFields({
    paywalled,
    coinPrice: coinsOn ? price : undefined,
    requiredTier: tier ?? undefined,
  });
  // The caption counts as stored (emoji as :name: tokens), so the limit here is the api's.
  const body = standInsToTokens(caption.trim());
  const captionError =
    body.length > MAX_CAPTION_LENGTH
      ? `Captions can be up to ${MAX_CAPTION_LENGTH} characters.`
      : "";
  const noGate =
    paywalled && fields.coinPrice === undefined && !fields.requiredTier;

  const pick = async (source: "library" | "camera") => {
    if (picking.current) return;
    picking.current = true;
    setError("");
    try {
      const { added, problem } = await pickPhotos(source, 1);
      if (problem) {
        setError(
          photoProblemMessage(
            problem,
            "That photo is too large. Try a smaller one.",
          ),
        );
      }
      if (added[0]) setPhoto(added[0]);
    } finally {
      picking.current = false;
    }
  };

  const items = photoSources().map(({ source, ...item }) => ({
    ...item,
    onPress: () => void pick(source),
  }));
  const choosePhoto = () => {
    if (items.length === 1) items[0].onPress();
    else area.current?.measureInWindow((x, y) => setMenuAnchor({ x, y }));
  };

  const post = async () => {
    if (!photo || busy || noGate || captionError) return;
    setBusy(true);
    setError("");
    try {
      await createPost({
        photo,
        caption: body,
        ...fields,
      });
      if (router.canGoBack()) router.back();
      else router.replace("/bamboon");
    } catch (e) {
      setError(userMessage(e, "Could not publish your post. Try again."));
      setBusy(false);
    }
  };

  return (
    <SettingsScreen title="New post">
      <Pressable
        ref={area}
        accessibilityRole="button"
        accessibilityLabel={photo ? "Change the photo" : "Add a photo"}
        onPress={choosePhoto}
        className="items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-primary bg-card active:opacity-80"
        style={{ height: ui(260) }}
      >
        {photo ? (
          <Image
            accessibilityLabel="Your photo"
            source={{ uri: photo.uri }}
            resizeMode="cover"
            style={{ width: "100%", height: "100%" }}
          />
        ) : (
          <View className="items-center gap-2">
            <MaterialCommunityIcons
              name="image-plus"
              size={ui(40)}
              color={colors.primary}
            />
            <Text className="text-body font-bold text-primary">
              Tap to add a photo
            </Text>
          </View>
        )}
      </Pressable>
      <OptionsMenu
        anchor={menuAnchor}
        onClose={() => setMenuAnchor(null)}
        items={items}
      />

      <View className="gap-1">
        <TextField
          label="Caption"
          value={caption}
          onChangeText={setCaption}
          error={captionError}
          placeholder="Say something about it"
          multiline
        />
        <View className="flex-row items-center justify-between">
          <Text className="text-meta text-muted">
            {body.length}/{MAX_CAPTION_LENGTH}
          </Text>
          <EmojiButton
            open={emojiOpen}
            onToggle={() => setEmojiOpen((open) => !open)}
          />
        </View>
        {emojiOpen ? (
          <EmojiTray
            onPick={(name: EmojiName) =>
              setCaption((t) => t + emojiStandIns[name])
            }
          />
        ) : null}
      </View>

      <ToggleRow
        label="Paywalled"
        description="Charge coins or ask for a plan to see it. You always see your own posts."
        value={paywalled}
        onValueChange={setPaywalled}
      />
      {paywalled ? (
        <View className="gap-3">
          <ToggleRow
            label="Charge coins"
            value={coinsOn}
            onValueChange={setCoinsOn}
          />
          {coinsOn ? (
            <View className="flex-row flex-wrap gap-2">
              {COIN_PRICE_PRESETS.map((preset) => (
                <Chip
                  key={preset}
                  role="radio"
                  label={`${preset} coins`}
                  selected={price === preset}
                  onPress={() => setPrice(preset)}
                />
              ))}
            </View>
          ) : null}
          <Text className="text-label font-bold text-ink">
            Also open to a plan
          </Text>
          <View className="flex-row flex-wrap gap-2">
            <Chip
              role="radio"
              label="No plan"
              selected={tier === null}
              onPress={() => setTier(null)}
            />
            <Chip
              role="radio"
              label={tiers.plus.name}
              selected={tier === "plus"}
              onPress={() => setTier("plus")}
            />
            <Chip
              role="radio"
              label={tiers.premium.name}
              selected={tier === "premium"}
              onPress={() => setTier("premium")}
            />
          </View>
          {noGate ? <FieldError>Pick a price or a plan.</FieldError> : null}
        </View>
      ) : null}

      {error ? <FieldError>{error}</FieldError> : null}
      <Button
        label="Post"
        onPress={() => void post()}
        disabled={!photo || noGate || captionError !== ""}
        loading={busy}
      />
    </SettingsScreen>
  );
}
