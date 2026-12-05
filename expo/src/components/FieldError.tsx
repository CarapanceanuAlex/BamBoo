import { Text } from "react-native";

// Inline error text; role "alert" so screen readers announce it.
export function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <Text accessibilityRole="alert" className="text-caption text-danger">
      {children}
    </Text>
  );
}
