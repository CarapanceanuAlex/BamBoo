import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { useAppTheme } from "../theme";
import type { Panda } from "../types";
import { AppModal } from "./AppModal";
import { decorativeA11y } from "./Decor";
import { PandaAvatar } from "./PandaAvatar";
import { PhotoCredit } from "./PandaCard";

// Stable fallback while the modal fades out with no panda.
const noPanda = { name: "", photos: [] };

type MatchModalProps = {
  visible: boolean;
  // Kept after the modal closes so the name stays while it fades out.
  panda: Panda | null;
  superLike: boolean;
  onClose: () => void;
  onSendMessage: () => void;
};

export function MatchModal({
  visible,
  panda,
  superLike,
  onClose,
  onSendMessage,
}: MatchModalProps) {
  const { colors } = useAppTheme();
  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title={superLike ? "Super match!" : "It's a match!"}
      primaryAction={{ label: "Send a message", onPress: onSendMessage }}
      secondaryAction={{ label: "Keep swiping", onPress: onClose }}
    >
      <View
        {...decorativeA11y}
        className="mb-4 flex-row items-center justify-center gap-4"
      >
        {/* You have no photo yet, so an account icon stands in like on the Notes row. */}
        <View
          className="items-center justify-center rounded-full bg-secondary"
          style={{ width: 80, height: 80 }}
        >
          <MaterialCommunityIcons
            name="account"
            size={44}
            color={colors.primary}
          />
        </View>
        <MaterialCommunityIcons
          name={superLike ? "star" : "heart"}
          size={32}
          color={superLike ? colors.accent : colors.primary}
        />
        <PandaAvatar panda={panda ?? noPanda} size={80} />
      </View>
      {panda?.photos[0] ? (
        <View className="mb-3 items-center">
          <PhotoCredit photo={panda.photos[0]} links />
        </View>
      ) : null}
      <Text className="text-center text-[15px] leading-[22px] text-ink">
        You and {panda?.name} like each other.
      </Text>
    </AppModal>
  );
}
