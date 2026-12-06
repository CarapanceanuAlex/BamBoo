import { Modal, Pressable, Text, View } from "react-native";

import { Button, type ButtonProps } from "./Button";
import { useAppTheme } from "../theme";
import { Card } from "./Card";

type ModalAction = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  // Overrides the slot's default look (primary first, secondary after).
  variant?: ButtonProps["variant"];
  icon?: ButtonProps["icon"];
};

type AppModalProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  children?: React.ReactNode;
  primaryAction?: ModalAction;
  secondaryAction?: ModalAction;
  // More secondary buttons below the secondary action.
  extraActions?: ModalAction[];
};

export function AppModal({
  visible,
  onClose,
  title,
  children,
  primaryAction,
  secondaryAction,
  extraActions,
}: AppModalProps) {
  const { cssVars } = useAppTheme();
  return (
    // onRequestClose handles the Android back button.
    <Modal
      transparent
      animationType="fade"
      visible={visible}
      onRequestClose={onClose}
    >
      {/* On web the Modal is portalled outside ThemeProvider, so re-apply the colour variables. */}
      <View
        className="flex-1 items-center justify-center px-[18px]"
        style={cssVars}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          className="absolute inset-0 bg-ink opacity-50"
        />
        <View className="w-full max-w-[400px]">
          <Card>
            <Text className="mb-3 text-heading font-extrabold text-primary">
              {title}
            </Text>
            {children}
            {primaryAction || secondaryAction || extraActions ? (
              <View className="mt-5 gap-3">
                {primaryAction ? (
                  <Button
                    variant={primaryAction.variant}
                    icon={primaryAction.icon}
                    label={primaryAction.label}
                    onPress={primaryAction.onPress}
                    disabled={primaryAction.disabled}
                    loading={primaryAction.loading}
                  />
                ) : null}
                {secondaryAction ? (
                  <Button
                    variant={secondaryAction.variant ?? "secondary"}
                    icon={secondaryAction.icon}
                    label={secondaryAction.label}
                    onPress={secondaryAction.onPress}
                  />
                ) : null}
                {extraActions?.map((action) => (
                  <Button
                    key={action.label}
                    variant={action.variant ?? "secondary"}
                    icon={action.icon}
                    label={action.label}
                    onPress={action.onPress}
                  />
                ))}
              </View>
            ) : null}
          </Card>
        </View>
      </View>
    </Modal>
  );
}
