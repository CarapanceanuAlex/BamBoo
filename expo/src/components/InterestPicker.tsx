import { useState } from "react";
import { Text, View } from "react-native";

import { interestCategories, interests } from "../interests";
import { Chip } from "./Chip";
import { TextField } from "./TextField";

// Grouped, searchable interest chips. With `max`, unselected chips lock once it is reached.
export function InterestPicker({
  selected,
  onChange,
  max,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  max?: number;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const full = max !== undefined && selected.length >= max;

  const toggle = (id: string) =>
    onChange(
      selected.includes(id)
        ? selected.filter((i) => i !== id)
        : [...selected, id],
    );

  return (
    <View className="gap-3">
      <TextField
        label="Search interests"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
      />
      {max !== undefined ? (
        <Text className="text-[13px] text-muted">
          {selected.length}/{max} picked
        </Text>
      ) : null}
      {needle &&
      !interests.some((i) => i.label.toLowerCase().includes(needle)) ? (
        <Text className="text-[14px] text-muted">
          No interests match &quot;{query.trim()}&quot;.
        </Text>
      ) : null}
      {interestCategories.map((category) => {
        const items = interests.filter(
          (i) =>
            i.category === category &&
            (!needle || i.label.toLowerCase().includes(needle)),
        );
        if (items.length === 0) return null;
        return (
          <View key={category} className="gap-2">
            <Text className="text-[14px] font-bold text-muted">{category}</Text>
            <View className="flex-row flex-wrap gap-2">
              {items.map((i) => (
                <Chip
                  key={i.id}
                  role="checkbox"
                  icon={i.icon}
                  label={i.label}
                  selected={selected.includes(i.id)}
                  disabled={full && !selected.includes(i.id)}
                  onPress={() => toggle(i.id)}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}
