import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

import {
  dataUrlBytes,
  MAX_IMAGE_BYTES,
  MAX_TOTAL_IMAGE_BYTES,
  toDataUrl,
} from "./chatPhotos";
import type { OptionsMenuItem } from "./components/OptionsMenu";
import type { ChatPhoto } from "./types";
import { shrinkForWeb } from "./webImage";

export type PhotoSource = "library" | "camera";

export type PhotoProblem = "camera" | "unreadable" | "tooBig";

const problemText = {
  camera: "Allow camera access in your settings to take a photo.",
  unreadable: "Could not add the photo.",
} as const;

// The message for a problem; `tooBig` differs by place (one photo or several).
export const photoProblemMessage = (problem: PhotoProblem, tooBig: string) =>
  problem === "tooBig" ? tooBig : problemText[problem];

// The "Photo library" and "Take photo" menu entries, without their action: the caller adds `onPress`.
export function photoSources(): {
  source: PhotoSource;
  label: string;
  icon: OptionsMenuItem["icon"];
}[] {
  return [
    { source: "library", label: "Photo library", icon: "image-outline" },
    // Web has no camera API here; its file picker covers the library.
    ...(Platform.OS === "web"
      ? []
      : [
          {
            source: "camera" as const,
            label: "Take photo",
            icon: "camera-outline" as const,
          },
        ]),
  ];
}

// Picks photos from the library or camera for chat and Bamboon posts: base64 on phones, shrunk on web, under the size caps; never throws.
// `usedBytes` = what the message already holds; `problem` says what stopped a photo (the others are still returned).
export async function pickPhotos(
  source: PhotoSource,
  room: number,
  usedBytes = 0,
): Promise<{ added: ChatPhoto[]; problem: PhotoProblem | null }> {
  try {
    // Only the camera needs a permission: the system photo picker works without library access.
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { added: [], problem: "camera" };
    }
    const options = {
      mediaTypes: ["images"],
      quality: 0.5,
      base64: true,
      allowsMultipleSelection: source === "library",
      selectionLimit: room,
    } satisfies ImagePicker.ImagePickerOptions;
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return { added: [], problem: null };
    const added: ChatPhoto[] = [];
    let tooBig = false;
    let unreadable = false;
    // The server caps a message's photos in total too, so stop adding before that cap, not after.
    let total = usedBytes;
    for (const asset of result.assets.slice(0, room)) {
      let photo: ChatPhoto | null = null;
      if (Platform.OS === "web") {
        const shrunk = await shrinkForWeb(asset.uri);
        if (shrunk) photo = { uri: asset.uri, ...shrunk };
        else unreadable = true;
      } else if (asset.base64) {
        photo = {
          uri: asset.uri,
          width: asset.width,
          height: asset.height,
          dataUrl: toDataUrl(asset.base64),
        };
      } else unreadable = true;
      if (!photo) continue;
      const bytes = dataUrlBytes(photo.dataUrl ?? "");
      if (bytes > MAX_IMAGE_BYTES || total + bytes > MAX_TOTAL_IMAGE_BYTES) {
        tooBig = true;
        continue;
      }
      total += bytes;
      added.push(photo);
    }
    return {
      added,
      problem: unreadable ? "unreadable" : tooBig ? "tooBig" : null,
    };
  } catch {
    return { added: [], problem: "unreadable" };
  }
}
