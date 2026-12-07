import { useRef, useState } from "react";
import { View } from "react-native";

import { userMessage } from "../api";
import type { UserProfile } from "../types";
import { Button } from "./Button";
import { FieldError } from "./FieldError";
import {
  BioField,
  InterestsField,
  LocationField,
  NameAgeFields,
  PhotosField,
  useProfileDraft,
  type Field,
} from "./ProfileFields";

type ProfileFormProps = {
  initial: UserProfile;
  // Rejects with an error whose message is shown under the form.
  onSubmit: (profile: UserProfile) => Promise<void>;
};

const allFields: Field[] = [
  "name",
  "age",
  "photos",
  "bio",
  "interests",
  "location",
];

// Edit profile: every field on one scrollable form. First-time setup uses ProfileSteps with the same fields.
export function ProfileForm({ initial, onSubmit }: ProfileFormProps) {
  const draft = useProfileDraft(initial);
  const [submitting, setSubmitting] = useState(false);
  // A ref too: a double tap before submitting renders would upload every photo twice.
  const saving = useRef(false);

  const submit = async () => {
    if (draft.locating || !draft.validate(allFields)) return;
    if (saving.current) return;
    saving.current = true;
    setSubmitting(true);
    try {
      await onSubmit(draft.toProfile());
    } catch (error) {
      draft.setFormError(userMessage(error, "Could not save."));
    } finally {
      saving.current = false;
      setSubmitting(false);
    }
  };

  return (
    <View className="gap-4">
      <PhotosField draft={draft} />
      <NameAgeFields draft={draft} />
      <BioField draft={draft} />
      <InterestsField draft={draft} />
      <LocationField draft={draft} />
      {draft.errors.form ? <FieldError>{draft.errors.form}</FieldError> : null}
      <Button
        label="Save"
        loading={submitting}
        disabled={draft.locating}
        onPress={submit}
      />
    </View>
  );
}
