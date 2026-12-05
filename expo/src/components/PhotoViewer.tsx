import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import {
  Animated,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "../theme";
import type { ChatPhoto } from "../types";

const CLOSE_DISTANCE = 100;

// Full-screen viewer for a message's photos: page sideways, tap, close button or swipe down to close.
export function PhotoViewer({
  photos,
  startIndex,
  onClose,
}: {
  photos: ChatPhoto[];
  // Null = closed.
  startIndex: number | null;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <Modal
      transparent
      visible={startIndex !== null}
      animationType={reduced ? "none" : "fade"}
      onRequestClose={onClose}
    >
      {/* Mounted only while open, so paging and drag state start fresh each time. */}
      {startIndex !== null ? (
        <ViewerBody
          photos={photos}
          startIndex={startIndex}
          reduced={reduced}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function ViewerBody({
  photos,
  startIndex,
  reduced,
  onClose,
}: {
  photos: ChatPhoto[];
  startIndex: number;
  reduced: boolean;
  onClose: () => void;
}) {
  const { cssVars, ui, colors, isDark } = useAppTheme();
  // Always a near-black backdrop (ink is light in dark mode), so the cream lantern-glyph text stays readable.
  const backdrop = isDark ? colors.background : colors.ink;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(startIndex);
  const scrollRef = useRef<ScrollView>(null);
  const [dy] = useState(() => new Animated.Value(0));
  // Made once per open: onClose only clears state and reduced motion does not change mid-view.
  // Vertical drags win over the sideways paging.
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.dy > 12 && g.dy > Math.abs(g.dx) * 1.5,
      onPanResponderMove: (_, g) => {
        if (!reduced) dy.setValue(Math.max(0, g.dy));
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > CLOSE_DISTANCE) onClose();
        else if (reduced) dy.setValue(0);
        else Animated.spring(dy, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => dy.setValue(0),
    }),
  );

  return (
    // On web the Modal is portalled outside ThemeProvider, so re-apply the colour variables.
    <View
      className="flex-1"
      style={[cssVars, { backgroundColor: backdrop }]}
      {...pan.panHandlers}
    >
      <Animated.View style={{ flex: 1, transform: [{ translateY: dy }] }}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          ref={scrollRef}
          // contentOffset is iOS-only; scrolling on layout opens the tapped photo everywhere.
          onLayout={() =>
            // The photo shown now (not the first one tapped), so a resize or rotation keeps the place.
            scrollRef.current?.scrollTo({
              x: index * width,
              animated: false,
            })
          }
          onMomentumScrollEnd={(e) =>
            setIndex(Math.round(e.nativeEvent.contentOffset.x / width))
          }
        >
          {photos.map((photo, i) => (
            <Pressable
              key={`${i}-${photo.uri}`}
              accessibilityRole="button"
              accessibilityLabel={`Photo ${i + 1} of ${photos.length}`}
              accessibilityHint={i === index ? "Closes the viewer" : undefined}
              onPress={onClose}
              style={{ width, height }}
            >
              <Image
                source={{ uri: photo.uri }}
                resizeMode="contain"
                style={{ width, height }}
              />
            </Pressable>
          ))}
        </ScrollView>
      </Animated.View>
      <View
        className="absolute inset-x-0 top-0 flex-row items-center justify-between px-[18px]"
        style={{ paddingTop: insets.top + 8 }}
      >
        <Text
          accessibilityLiveRegion="polite"
          className="text-button font-bold text-lantern-glyph"
        >
          {photos.length > 1 ? `${index + 1} / ${photos.length}` : ""}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close photo"
          hitSlop={8}
          onPress={onClose}
          className="h-11 w-11 items-center justify-center rounded-full active:opacity-80"
        >
          <MaterialCommunityIcons
            name="close"
            size={ui(28)}
            color={colors.lanternGlyph}
          />
        </Pressable>
      </View>
    </View>
  );
}
