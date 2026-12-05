import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState, type SetStateAction } from "react";
import { Image, Pressable, Text, View } from "react-native";

import { userMessage } from "../api";
import { useAppTheme } from "../theme";
import type { Photo } from "../types";
import { AppModal } from "./AppModal";
import { FieldError } from "./FieldError";

export const MAX_PHOTOS = 6;

// Local until Save: the session uploads new photos and swaps in the server's ids then.
let draftCounter = 0;

const cell = "aspect-[3/4] w-[31%] overflow-hidden rounded-md";
const pickOptions = {
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [3, 4],
  quality: 0.7,
} satisfies ImagePicker.ImagePickerOptions;

// Up to six photos in a 3 x 2 grid; the first is the main photo. Add from library or camera, delete, or set as main.
export function PhotoGrid({
  photos,
  onChange,
  error,
}: {
  photos: Photo[];
  // Updater form, so a photo that arrives after the picker closes lands on the latest list.
  onChange: (update: SetStateAction<Photo[]>) => void;
  error?: string;
}) {
  const { colors } = useAppTheme();
  const [choosing, setChoosing] = useState(false);
  const [deleting, setDeleting] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  // State lags a tick behind a fast second tap; the ref blocks it.
  const picking = useRef(false);
  const [actionError, setActionError] = useState("");

  const pick = async (source: "library" | "camera") => {
    setChoosing(false);
    if (picking.current || photos.length >= MAX_PHOTOS) return;
    picking.current = true;
    setActionError("");
    setBusy(true);
    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setActionError(
          source === "camera"
            ? "Allow camera access in your settings to take a photo."
            : "Allow photo access in your settings to pick a photo.",
        );
        return;
      }
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(pickOptions)
          : await ImagePicker.launchImageLibraryAsync(pickOptions);
      if (result.canceled) return;
      const { uri } = result.assets[0];
      const photo: Photo = {
        id: `draft-photo-${Date.now()}-${draftCounter++}`,
        url: uri,
        thumbUrl: uri,
        alt: "Your photo",
        source: "user",
      };
      onChange((prev) => (prev.length >= MAX_PHOTOS ? prev : [...prev, photo]));
    } catch (e) {
      setActionError(userMessage(e, "Could not add the photo."));
    } finally {
      picking.current = false;
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    const target = deleting;
    setDeleting(null);
    if (target) onChange((prev) => prev.filter((p) => p.id !== target.id));
  };

  const setMain = (photo: Photo) =>
    onChange((prev) => [photo, ...prev.filter((p) => p.id !== photo.id)]);

  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap gap-x-[3.5%]">
        {Array.from({ length: MAX_PHOTOS }, (_, index) => {
          const photo = photos[index];
          if (photo) {
            return (
              <View
                key={photo.id}
                className={`${cell} mb-2 border border-border`}
              >
                <Image
                  accessibilityLabel={
                    index === 0 ? "Main photo" : `Photo ${index + 1}`
                  }
                  source={{ uri: photo.thumbUrl }}
                  resizeMode="cover"
                  style={{ width: "100%", height: "100%" }}
                />
                {index === 0 ? (
                  <View className="absolute left-1 top-1 rounded-full bg-primary px-2 py-[2px]">
                    <Text className="text-[11px] font-bold text-on-primary">
                      Main
                    </Text>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Set photo ${index + 1} as main`}
                    onPress={() => setMain(photo)}
                    className="absolute inset-x-1 bottom-1 items-center rounded-full border border-primary bg-card py-1 active:opacity-80"
                  >
                    <Text className="text-[11px] font-bold text-primary">
                      Set as main
                    </Text>
                  </Pressable>
                )}
                {photos.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete photo ${index + 1}`}
                    hitSlop={8}
                    onPress={() => setDeleting(photo)}
                    className="absolute right-1 top-1 h-7 w-7 items-center justify-center rounded-full border border-primary bg-card active:opacity-80"
                  >
                    <MaterialCommunityIcons
                      name="close"
                      size={16}
                      color={colors.primary}
                    />
                  </Pressable>
                ) : null}
              </View>
            );
          }
          return index === photos.length ? (
            <Pressable
              key="add"
              accessibilityRole="button"
              accessibilityLabel="Add a photo"
              disabled={busy}
              onPress={() => setChoosing(true)}
              className={`${cell} mb-2 items-center justify-center border-2 border-dashed border-primary bg-card active:opacity-80 ${busy ? "opacity-50" : ""}`}
            >
              <MaterialCommunityIcons
                name="camera-plus-outline"
                size={28}
                color={colors.primary}
              />
            </Pressable>
          ) : (
            <View
              key={`empty-${index}`}
              className={`${cell} mb-2 border border-dashed border-border`}
            />
          );
        })}
      </View>
      <Text className="text-[13px] text-muted">
        {photos.length}/{MAX_PHOTOS} photos. The main photo shows first.
      </Text>
      {error || actionError ? (
        <FieldError>{error || actionError}</FieldError>
      ) : null}
      <AppModal
        visible={choosing}
        onClose={() => setChoosing(false)}
        title="Add a photo"
        primaryAction={{
          label: "Choose from library",
          onPress: () => void pick("library"),
        }}
        secondaryAction={{
          label: "Take a photo",
          onPress: () => void pick("camera"),
        }}
        extraActions={[{ label: "Cancel", onPress: () => setChoosing(false) }]}
      />
      <AppModal
        visible={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this photo?"
        primaryAction={{ label: "Delete", onPress: confirmDelete }}
        secondaryAction={{ label: "Cancel", onPress: () => setDeleting(null) }}
      >
        <Text className="text-[15px] text-ink">
          It will be removed from your profile.
        </Text>
      </AppModal>
    </View>
  );
}
