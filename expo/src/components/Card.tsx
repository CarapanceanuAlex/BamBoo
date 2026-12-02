import { View } from "react-native";

type CardProps = {
  children: React.ReactNode;
  // Replaces the default shape and padding (rounded-[7px] p-7); the border and fill stay.
  className?: string;
};

export function Card({ children, className }: CardProps) {
  return (
    <View
      className={`border-2 border-primary bg-card ${className ?? "rounded-[7px] p-7"}`}
    >
      {children}
    </View>
  );
}
