import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { useAppTheme } from "../theme";
import { OptionsMenu, type OptionsMenuItem } from "./OptionsMenu";

// The buttons left of a composer's input (paperclip, gift), shared by chat and comments.
// The paperclip opens a menu of `items`; with one item it runs that item directly (and shows a keyboard icon while that
// item is `active`, so pressing it again closes its tray), with none it is hidden.
export function ComposerTools({
  items,
  giftOpen,
  giftLabel,
  onToggleGift,
  onOpenMenu,
}: {
  items: OptionsMenuItem[];
  giftOpen: boolean;
  // "Send a gift" in chat, "Add a gift" under a comment.
  giftLabel: string;
  onToggleGift: () => void;
  // The paperclip was pressed: the host closes its trays.
  onOpenMenu: () => void;
}) {
  const { colors, ui } = useAppTheme();
  const clip = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const single = items.length === 1 ? items[0] : null;
  return (
    <>
      {items.length > 0 ? (
        <Pressable
          ref={clip}
          accessibilityRole="button"
          accessibilityLabel={
            single
              ? single.active
                ? `Close ${single.label}`
                : single.label
              : "More options"
          }
          accessibilityState={
            single
              ? { disabled: !!single.disabled }
              : { expanded: anchor !== null }
          }
          disabled={single?.disabled}
          hitSlop={4}
          onPress={() => {
            if (single) {
              single.onPress();
              return;
            }
            onOpenMenu();
            clip.current?.measureInWindow((x, y) => setAnchor({ x, y }));
          }}
          className={`h-12 w-10 items-center justify-center rounded-full active:opacity-80 ${
            single?.disabled ? "opacity-40" : ""
          }`}
        >
          <MaterialCommunityIcons
            name={single?.active ? "keyboard-outline" : "paperclip"}
            size={ui(26)}
            color={colors.ink}
          />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={giftOpen ? "Close gifts" : giftLabel}
        hitSlop={8}
        onPress={onToggleGift}
        className="h-12 w-10 items-center justify-center rounded-full active:opacity-80"
      >
        <MaterialCommunityIcons
          name={giftOpen ? "keyboard-outline" : "gift-outline"}
          size={ui(26)}
          color={colors.ink}
        />
      </Pressable>
      <OptionsMenu
        anchor={anchor}
        onClose={() => setAnchor(null)}
        items={items}
      />
    </>
  );
}

// The emoji button at the right end of the input pill; the keyboard icon shows while the tray is open.
export function EmojiButton({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  const { colors, ui } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? "Keyboard" : "Emoji"}
      hitSlop={8}
      onPress={onToggle}
      className="h-12 w-9 items-center justify-center active:opacity-80"
    >
      <MaterialCommunityIcons
        name={open ? "keyboard-outline" : "emoticon-happy-outline"}
        size={ui(24)}
        color={colors.ink}
      />
    </Pressable>
  );
}
