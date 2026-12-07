import { useRef, useState } from "react";
import { Text, View } from "react-native";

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
  type ProfileDraft,
} from "./ProfileFields";

type Step = {
  title: string;
  fields: Field[];
  render: (draft: ProfileDraft) => React.ReactNode;
};

const steps: Step[] = [
  {
    title: "Name & age",
    fields: ["name", "age"],
    render: (draft) => <NameAgeFields draft={draft} />,
  },
  {
    title: "Photos",
    fields: ["photos"],
    render: (draft) => <PhotosField draft={draft} />,
  },
  {
    title: "Bio",
    fields: ["bio"],
    render: (draft) => <BioField draft={draft} />,
  },
  {
    title: "Interests",
    fields: ["interests"],
    render: (draft) => <InterestsField draft={draft} />,
  },
  {
    title: "Location",
    fields: ["location"],
    render: (draft) => <LocationField draft={draft} />,
  },
];

// First-time profile setup: one step at a time with a progress bar, validated per step.
export function ProfileSteps({
  onSubmit,
}: {
  // Rejects with an error whose message is shown under the step.
  onSubmit: (profile: UserProfile) => Promise<void>;
}) {
  const draft = useProfileDraft();
  const [index, setIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  // A ref too: a double tap before submitting renders would upload every photo twice.
  const saving = useRef(false);
  const step = steps[index];
  const last = index === steps.length - 1;
  // Location is the last step: the device fix is only asked for once the user gets there.
  const locationIndex = steps.length - 1;

  const next = async () => {
    if (!draft.validate(step.fields)) return;
    if (!last) {
      setIndex(index + 1);
      if (index + 1 === locationIndex) void draft.locate(true);
      return;
    }
    if (draft.locating) return;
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
      <View className="gap-2">
        <Text className="text-label font-bold text-muted">
          Step {index + 1} of {steps.length}: {step.title}
        </Text>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 1, max: steps.length, now: index + 1 }}
          className="h-2 overflow-hidden rounded-full bg-border"
        >
          <View
            className="h-2 rounded-full bg-primary"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </View>
      </View>
      {step.render(draft)}
      {draft.errors.form ? <FieldError>{draft.errors.form}</FieldError> : null}
      <View className="flex-row gap-3">
        {index > 0 ? (
          <Button
            variant="secondary"
            label="Back"
            onPress={() => setIndex(index - 1)}
            className="min-h-[52px] flex-1 flex-row items-center justify-center py-4"
          />
        ) : null}
        <Button
          label={last ? "Start swiping" : "Next"}
          loading={submitting}
          disabled={last && draft.locating}
          onPress={next}
          className="min-h-[52px] flex-1 flex-row items-center justify-center py-4"
        />
      </View>
    </View>
  );
}
