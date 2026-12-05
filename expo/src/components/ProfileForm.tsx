import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { userMessage } from "../api";
import { MAX_INTERESTS, MIN_INTERESTS } from "../interests";
import type { Coords, Photo, UserProfile } from "../types";
import { Button } from "./Button";
import { InterestPicker } from "./InterestPicker";
import { PandaAvatar } from "./PandaAvatar";
import { FieldError } from "./FieldError";
import { TextField } from "./TextField";

const BIO_MAX_LENGTH = 200;

type Errors = Partial<
  Record<"name" | "age" | "bio" | "interests" | "location" | "form", string>
>;

type ProfileFormProps = {
  initial?: UserProfile | null;
  submitLabel: string;
  // Rejects with an error whose message is shown under the form.
  onSubmit: (profile: UserProfile) => Promise<void>;
};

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

// Shared by profile setup and Edit profile.
export function ProfileForm({
  initial,
  submitLabel,
  onSubmit,
}: ProfileFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [age, setAge] = useState(initial ? String(initial.age) : "");
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [interests, setInterests] = useState(initial?.interests ?? []);
  const [location, setLocation] = useState(initial?.location ?? "");
  const [coords, setCoords] = useState<Coords | undefined>(initial?.coords);
  // Setup starts locating on open, so the first render already shows it.
  const [locating, setLocating] = useState(!initial);
  const [locationNote, setLocationNote] = useState("");
  const [photo, setPhoto] = useState<Photo | undefined>(initial?.photos[0]);
  const [photoError, setPhotoError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  const mounted = useRef(false);
  const busy = useRef(false);
  const autoStarted = useRef(false);
  // Set once the user types a city, so the setup prefill cannot overwrite it.
  const typed = useRef(false);

  const pickPhoto = async () => {
    setPhotoError("");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPhotoError("Allow photo access in your settings to pick a photo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.7,
    });
    if (result.canceled) return;
    const { uri } = result.assets[0];
    setPhoto({
      id: "user-photo",
      url: uri,
      thumbUrl: uri,
      alt: "Your photo",
      source: "user",
    });
  };

  // auto: setup prefill, which yields to anything the user already typed.
  const locate = useCallback(async (auto: boolean) => {
    if (busy.current) return;
    busy.current = true;
    const fix = await findMe();
    busy.current = false;
    if (!mounted.current) return;
    setLocating(false);
    setLocationNote(fix.note ?? "");
    if (auto && typed.current) return;
    if (fix.coords) setCoords(fix.coords);
    if (fix.placeName) setLocation(fix.placeName);
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (!initial && !autoStarted.current) {
      autoStarted.current = true;
      void locate(true);
    }
    return () => {
      mounted.current = false;
    };
  }, [initial, locate]);

  const submit = async () => {
    if (locating) return;
    const ageNumber = Number(age);
    const next: Errors = {
      name: name.trim() ? undefined : "Enter a name.",
      age:
        Number.isInteger(ageNumber) && ageNumber >= 18 && ageNumber <= 99
          ? undefined
          : "Enter an age from 18 to 99.",
      bio: bio.trim() ? undefined : "Write a short bio.",
      interests:
        interests.length >= MIN_INTERESTS
          ? undefined
          : `Pick at least ${MIN_INTERESTS} interests.`,
      location: location.trim() ? undefined : "Enter a location.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        age: ageNumber,
        bio: bio.trim(),
        interests,
        location: location.trim(),
        coords,
        photos: photo ? [photo] : [],
      });
    } catch (error) {
      setErrors({ form: userMessage(error, "Could not save.") });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View className="gap-4">
      <View className="items-center gap-2">
        <PandaAvatar
          panda={{ name: name || "?", photos: photo ? [photo] : [] }}
          size={96}
        />
        <Pressable
          accessibilityRole="button"
          className="min-h-11 justify-center px-3 active:opacity-80"
          onPress={pickPhoto}
        >
          <Text className="text-[14px] font-bold text-primary">
            {photo ? "Change photo" : "Add a photo"}
          </Text>
        </Pressable>
        {photoError ? <FieldError>{photoError}</FieldError> : null}
      </View>
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        maxLength={30}
        error={errors.name}
      />
      <TextField
        label="Age"
        value={age}
        onChangeText={setAge}
        keyboardType="number-pad"
        maxLength={2}
        error={errors.age}
      />
      <TextField
        label="Bio"
        value={bio}
        onChangeText={setBio}
        maxLength={BIO_MAX_LENGTH}
        multiline
        error={errors.bio}
      />
      <View className="gap-2">
        <Text className="text-[14px] font-bold text-ink">Interests</Text>
        <InterestPicker
          selected={interests}
          onChange={setInterests}
          max={MAX_INTERESTS}
        />
        {errors.interests ? <FieldError>{errors.interests}</FieldError> : null}
      </View>
      <TextField
        label="Location"
        value={location}
        onChangeText={(text) => {
          typed.current = true;
          setLocation(text);
          // Coords would no longer match the typed city; distances fall back until the next locate.
          setCoords(undefined);
        }}
        maxLength={40}
        error={errors.location}
      />
      <Button
        variant="secondary"
        icon="crosshairs-gps"
        label={locating ? "Locating…" : "Use my location"}
        loading={locating}
        onPress={() => {
          if (busy.current) return;
          setLocating(true);
          setLocationNote("");
          void locate(false);
        }}
      />
      {locationNote ? (
        <Text className="-mt-2 text-[13px] text-muted">{locationNote}</Text>
      ) : null}
      {errors.form ? <FieldError>{errors.form}</FieldError> : null}
      <Button
        label={submitLabel}
        loading={submitting}
        disabled={locating}
        onPress={submit}
      />
    </View>
  );
}
