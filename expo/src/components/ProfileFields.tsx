import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";

import { MAX_INTERESTS, MIN_INTERESTS } from "../interests";
import type { Coords, Photo, UserProfile } from "../types";
import { Button } from "./Button";
import { FieldError } from "./FieldError";
import { InterestPicker } from "./InterestPicker";
import { PhotoGrid } from "./PhotoGrid";
import { TextField } from "./TextField";

export const NAME_MAX_LENGTH = 30;
export const BIO_MAX_LENGTH = 200;

// The one place for these two rules; the setup form and Account details both use them.
export const nameProblem = (name: string) =>
  name.trim() ? undefined : "Enter a name.";
export const bioProblem = (bio: string) =>
  bio.trim() ? undefined : "Write a short bio.";

export type Field =
  "name" | "age" | "photos" | "bio" | "interests" | "location";
type Errors = Partial<Record<Field | "form", string>>;

type Fix = { coords?: Coords; placeName?: string; note?: string };

// Device position plus "City, Country"; never throws, failures come back as a note.
async function findMe(): Promise<Fix> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return { note: "Location is off. Type your city instead." };
    }
    const { coords: here } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const coords = { lat: here.latitude, lng: here.longitude };
    let place: Location.LocationGeocodedAddress | undefined;
    try {
      [place] = await Location.reverseGeocodeAsync(here);
    } catch {
      // Web has no reverse geocoding; the user types the city instead.
    }
    const city = place?.city ?? place?.subregion ?? place?.region;
    const placeName = [city, place?.country].filter(Boolean).join(", ");
    return placeName
      ? { coords, placeName }
      : { coords, note: "Found you, but not your city. Type it in." };
  } catch {
    return { note: "Could not find you. Type your city instead." };
  }
}

// Field state and validation shared by the setup steps and the Edit profile form.
export function useProfileDraft(initial?: UserProfile | null) {
  const [name, setName] = useState(initial?.name ?? "");
  const [age, setAge] = useState(initial ? String(initial.age) : "");
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [interests, setInterests] = useState(initial?.interests ?? []);
  const [location, setLocation] = useState(initial?.location ?? "");
  const [coords, setCoords] = useState<Coords | undefined>(initial?.coords);
  const [photos, setPhotos] = useState<Photo[]>(initial?.photos ?? []);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  const mounted = useRef(false);
  const busy = useRef(false);
  // Set once the user types a city, so the setup prefill cannot overwrite it.
  const typed = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // auto: setup prefill, which yields to anything the user already typed.
  const locate = useCallback(async (auto: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setLocating(true);
    setLocationNote("");
    const fix = await findMe();
    busy.current = false;
    if (!mounted.current) return;
    setLocating(false);
    setLocationNote(fix.note ?? "");
    if (auto && typed.current) return;
    if (fix.coords) setCoords(fix.coords);
    if (fix.placeName) setLocation(fix.placeName);
  }, []);

  const ageNumber = Number(age);
  const problems: Record<Field, string | undefined> = {
    name: nameProblem(name),
    age:
      Number.isInteger(ageNumber) && ageNumber >= 18 && ageNumber <= 99
        ? undefined
        : "Enter an age from 18 to 99.",
    photos: photos.length > 0 ? undefined : "Add at least one photo.",
    bio: bioProblem(bio),
    interests:
      interests.length >= MIN_INTERESTS
        ? undefined
        : `Pick at least ${MIN_INTERESTS} interests.`,
    location: location.trim() ? undefined : "Enter a location.",
  };

  // Shows and returns whether the given fields are valid.
  const validate = (fields: Field[]) => {
    const next: Errors = {};
    for (const field of fields) next[field] = problems[field];
    setErrors(next);
    return fields.every((field) => !problems[field]);
  };

  const toProfile = (): UserProfile => ({
    name: name.trim(),
    age: ageNumber,
    bio: bio.trim(),
    interests,
    location: location.trim(),
    coords,
    photos,
  });

  return {
    name,
    setName,
    age,
    setAge,
    bio,
    setBio,
    interests,
    setInterests,
    location,
    setLocation: (text: string) => {
      typed.current = true;
      setLocation(text);
      // Coords would no longer match the typed city; distances fall back until the next locate.
      setCoords(undefined);
    },
    photos,
    setPhotos,
    locating,
    locationNote,
    locate,
    errors,
    setFormError: (form: string) => setErrors({ form }),
    validate,
    toProfile,
  };
}

export type ProfileDraft = ReturnType<typeof useProfileDraft>;

export function NameAgeFields({ draft }: { draft: ProfileDraft }) {
  return (
    <View className="gap-4">
      <TextField
        label="Name"
        value={draft.name}
        onChangeText={draft.setName}
        maxLength={NAME_MAX_LENGTH}
        error={draft.errors.name}
      />
      <TextField
        label="Age"
        value={draft.age}
        onChangeText={draft.setAge}
        keyboardType="number-pad"
        maxLength={2}
        error={draft.errors.age}
      />
    </View>
  );
}

export function PhotosField({ draft }: { draft: ProfileDraft }) {
  return (
    <View className="gap-2">
      <Text className="text-label font-bold text-ink">Photos</Text>
      <PhotoGrid
        photos={draft.photos}
        onChange={draft.setPhotos}
        error={draft.errors.photos}
      />
    </View>
  );
}

export function BioField({ draft }: { draft: ProfileDraft }) {
  return (
    <TextField
      label="Bio"
      value={draft.bio}
      onChangeText={draft.setBio}
      maxLength={BIO_MAX_LENGTH}
      multiline
      error={draft.errors.bio}
    />
  );
}

export function InterestsField({ draft }: { draft: ProfileDraft }) {
  return (
    <View className="gap-2">
      <Text className="text-label font-bold text-ink">Interests</Text>
      <InterestPicker
        selected={draft.interests}
        onChange={draft.setInterests}
        max={MAX_INTERESTS}
      />
      {draft.errors.interests ? (
        <FieldError>{draft.errors.interests}</FieldError>
      ) : null}
    </View>
  );
}

export function LocationField({ draft }: { draft: ProfileDraft }) {
  return (
    <View className="gap-4">
      <TextField
        label="Location"
        value={draft.location}
        onChangeText={draft.setLocation}
        maxLength={40}
        error={draft.errors.location}
      />
      <Button
        variant="secondary"
        icon="crosshairs-gps"
        label={draft.locating ? "Locating…" : "Use my location"}
        loading={draft.locating}
        onPress={() => void draft.locate(false)}
      />
      {draft.locationNote ? (
        <Text className="-mt-2 text-caption text-muted">
          {draft.locationNote}
        </Text>
      ) : null}
    </View>
  );
}
