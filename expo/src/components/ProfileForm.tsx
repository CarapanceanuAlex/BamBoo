import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { userMessage } from "../api";
import { allInterests } from "../filters";
import type { Panda, Photo, UserProfile } from "../types";
import { Button } from "./Button";
import { Chip } from "./Chip";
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

const speciesOptions: { value: Panda["species"]; label: string }[] = [
  { value: "giant", label: "Giant panda" },
  { value: "red", label: "Red panda" },
];

// Shared by profile setup and Edit profile.
export function ProfileForm({
  initial,
  submitLabel,
  onSubmit,
}: ProfileFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [species, setSpecies] = useState<Panda["species"]>(
    initial?.species ?? "giant",
  );
  const [age, setAge] = useState(initial ? String(initial.age) : "");
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [interests, setInterests] = useState(initial?.interests ?? []);
  const [location, setLocation] = useState(initial?.location ?? "");
  const [photo, setPhoto] = useState<Photo | undefined>(initial?.photos[0]);
  const [photoError, setPhotoError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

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

  const submit = async () => {
    const ageNumber = Number(age);
    const next: Errors = {
      name: name.trim() ? undefined : "Enter a name.",
      age:
        Number.isInteger(ageNumber) && ageNumber >= 18 && ageNumber <= 99
          ? undefined
          : "Enter an age from 18 to 99.",
      bio: bio.trim() ? undefined : "Write a short bio.",
      interests: interests.length > 0 ? undefined : "Pick at least one.",
      location: location.trim() ? undefined : "Enter a location.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        species,
        age: ageNumber,
        bio: bio.trim(),
        interests,
        location: location.trim(),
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
      <View className="gap-2">
        <Text className="text-[14px] font-bold text-ink">Species</Text>
        <View accessibilityRole="radiogroup" className="flex-row gap-2">
          {speciesOptions.map((option) => (
            <Chip
              key={option.value}
              role="radio"
              label={option.label}
              selected={species === option.value}
              onPress={() => setSpecies(option.value)}
            />
          ))}
        </View>
      </View>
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
        <View className="flex-row flex-wrap gap-2">
          {allInterests.map((interest) => (
            <Chip
              key={interest}
              role="checkbox"
              label={interest}
              selected={interests.includes(interest)}
              onPress={() =>
                setInterests((prev) =>
                  prev.includes(interest)
                    ? prev.filter((i) => i !== interest)
                    : [...prev, interest],
                )
              }
            />
          ))}
        </View>
        {errors.interests ? <FieldError>{errors.interests}</FieldError> : null}
      </View>
      <TextField
        label="Location"
        value={location}
        onChangeText={setLocation}
        maxLength={40}
        error={errors.location}
      />
      {errors.form ? <FieldError>{errors.form}</FieldError> : null}
      <Button label={submitLabel} loading={submitting} onPress={submit} />
    </View>
  );
}
