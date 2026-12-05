import { Text, View } from "react-native";

// Marks pandas answered by the chat model, so it is clear who is real.
export function AiTag() {
  return (
    <View className="self-start rounded-full border border-primary px-2 py-[1px]">
      <Text className="text-[12px] font-bold text-primary">AI</Text>
    </View>
  );
}
