import { useState } from "react";
import { Text, View } from "react-native";

import { userMessage } from "../api";
import { useMood } from "../state/mood";
import { AppModal } from "./AppModal";
import { Button } from "./Button";
import { FieldError } from "./FieldError";

// The menu of one of my BamBOOning posts: Delete post, then a confirm step. Mount it to open; `onClose` closes it.
export function OwnPostMenu({
  postId,
  onClose,
}: {
  postId: string;
  onClose: () => void;
}) {
  const { deletePost } = useMood();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await deletePost(postId);
      onClose();
    } catch (e) {
      setError(userMessage(e, "Could not delete the post. Try again."));
      setBusy(false);
    }
  };

  return confirming ? (
    <AppModal
      visible
      onClose={onClose}
      title="Delete this post?"
      primaryAction={{
        label: "Delete",
        variant: "danger",
        onPress: () => void remove(),
        loading: busy,
      }}
      secondaryAction={{ label: "Cancel", onPress: onClose }}
    >
      <View className="gap-3">
        <Text className="text-body text-ink">
          The photo and its comments are gone for good.
        </Text>
        {error ? <FieldError>{error}</FieldError> : null}
      </View>
    </AppModal>
  ) : (
    <AppModal
      visible
      onClose={onClose}
      title="Your post"
      secondaryAction={{ label: "Cancel", onPress: onClose }}
    >
      <Button
        variant="danger"
        icon="delete-outline"
        label="Delete post"
        onPress={() => setConfirming(true)}
      />
    </AppModal>
  );
}
