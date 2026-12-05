import { useState } from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";

import { useAppTheme } from "../theme";
import { FieldError } from "./FieldError";

type TextFieldProps = Pick<
  TextInputProps,
  | "value"
  | "onChangeText"
  | "placeholder"
  | "maxLength"
  | "keyboardType"
  | "autoCapitalize"
  | "autoComplete"
  | "secureTextEntry"
  | "multiline"
> & {
  label: string;
  error?: string;
};

// Labelled input with an inline error; the pill border shows focus because web has no focus ring.
export function TextField({
  label,
  error,
  multiline,
  ...input
}: TextFieldProps) {
  const { colors } = useAppTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View className="gap-1">
      <Text className="text-label font-bold text-ink">{label}</Text>
      <View
        className={`min-h-11 justify-center border bg-background px-4 ${
          multiline ? "rounded-2xl" : "rounded-full"
        } ${error ? "border-danger" : focused ? "border-primary" : "border-border-strong"}`}
      >
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          className={`py-2 text-body text-ink ${multiline ? "min-h-[88px]" : ""}`}
          {...input}
        />
      </View>
      {error ? <FieldError>{error}</FieldError> : null}
    </View>
  );
}
