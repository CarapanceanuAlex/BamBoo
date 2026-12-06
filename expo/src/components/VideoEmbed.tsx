import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme } from "../theme";
import type { PostVideo } from "../types";
import { coverSize } from "../moodReels";
import {
  thumbnailFallbackUrl,
  thumbnailUrl,
  type VideoPlayerHandle,
} from "../videoEmbed";
import { Button } from "./Button";
import { decorativeA11y } from "./Decor";
import { NoTabSwipe } from "./TabSwipe";
import { VideoPlayer } from "./VideoPlayer";

// A reel video filling its page (`width` x `height`): the 16:9 player is scaled to cover it and the rest is clipped by the page.
// The official player mounts only while `active` (the page in view), so swiping away stops it.
// YouTube plays by itself (`autoplay`, muted) without controls and ignoring touches, so the page keeps scrolling over it;
// a tap anywhere on it toggles the sound. Under reduced motion it waits for a tap that starts it with sound.
// Facebook cannot be driven or muted, so it shows a placeholder and "Watch with sound" mounts its normal player with controls,
// fitted (not cropped) so the controls stay reachable.
// Remount it (key) when `active` changes so a tap does not carry over. The source credit is shown by the caller.
export function VideoEmbed({
  video,
  title,
  active,
  autoplay,
  width,
  height,
}: {
  video: PostVideo;
  title: string;
  active: boolean;
  autoplay: boolean;
  width: number;
  height: number;
}) {
  const { colors, ui } = useAppTheme();
  const reduced = useReducedMotion();
  const player = useRef<VideoPlayerHandle>(null);
  const [tapped, setTapped] = useState(false);
  // YouTube's sound state: it starts muted when it autoplays.
  const [muted, setMuted] = useState(autoplay);
  const youtube = video.provider === "youtube";
  const playing = active && (youtube ? autoplay || tapped : tapped);
  // hq720 is missing for some videos; the medium picture then stands in.
  const [thumbFailed, setThumbFailed] = useState(false);
  const thumb = thumbFailed ? thumbnailFallbackUrl(video) : thumbnailUrl(video);

  // The speaker shows for a moment on start and after each tap.
  const fade = useSharedValue(0);
  const flash = () => {
    fade.set(1);
    fade.set(withDelay(900, withTiming(0, { duration: reduced ? 0 : 300 })));
  };
  useEffect(() => {
    if (playing && youtube) {
      fade.set(1);
      fade.set(withDelay(1500, withTiming(0, { duration: reduced ? 0 : 300 })));
    }
  }, [playing, youtube, fade, reduced]);
  const speakerStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));

  const toggleSound = () => {
    const next = !muted;
    player.current?.setMuted(next);
    setMuted(next);
    flash();
  };

  const cover = coverSize(width, height);
  const coverStyle = {
    position: "absolute",
    left: (width - cover.width) / 2,
    top: (height - cover.height) / 2,
    width: cover.width,
    height: cover.height,
  } as const;

  return (
    <View
      className="absolute inset-0"
      style={{ backgroundColor: colors.shadowDeep }}
    >
      {playing && !youtube ? (
        // Facebook's own controls take its drags (and the page's swipes) while it plays.
        <View
          className="absolute inset-x-0 top-0 justify-center"
          style={{ height }}
        >
          <View style={{ aspectRatio: 16 / 9 }}>
            <NoTabSwipe style={{ flex: 1 }}>
              <VideoPlayer video={video} title={title} />
            </NoTabSwipe>
          </View>
        </View>
      ) : (
        <>
          {thumb ? (
            // Under the player too, so the page is never empty while it loads.
            <Image
              {...decorativeA11y}
              source={{ uri: thumb }}
              onError={() => setThumbFailed(true)}
              resizeMode="cover"
              style={coverStyle}
            />
          ) : (
            <View
              {...decorativeA11y}
              className="absolute inset-0 items-center justify-center bg-primary-dark"
            >
              <MaterialCommunityIcons
                name="panda"
                size={ui(96)}
                color={colors.onPrimary}
                style={{ opacity: 0.25 }}
              />
            </View>
          )}
          {playing ? (
            <>
              <View style={coverStyle}>
                <VideoPlayer
                  ref={player}
                  video={video}
                  title={title}
                  muted={autoplay}
                  controls={false}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={muted ? "Turn sound on" : "Turn sound off"}
                onPress={toggleSound}
                className="absolute inset-0"
              />
              <Animated.View
                {...decorativeA11y}
                style={[
                  {
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: 0,
                    right: 0,
                    alignItems: "center",
                    justifyContent: "center",
                    pointerEvents: "none",
                  },
                  speakerStyle,
                ]}
              >
                <View
                  className="items-center justify-center rounded-full bg-card-overlay"
                  style={{ width: ui(64), height: ui(64) }}
                >
                  <MaterialCommunityIcons
                    name={muted ? "volume-off" : "volume-high"}
                    size={ui(36)}
                    color={colors.ink}
                  />
                </View>
              </Animated.View>
            </>
          ) : youtube ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Play video: ${title}`}
              onPress={() => setTapped(true)}
              className="absolute inset-0 items-center justify-center active:opacity-90"
            >
              <View
                {...decorativeA11y}
                className="items-center justify-center rounded-full bg-ink opacity-90"
                style={{ width: ui(60), height: ui(60) }}
              >
                <MaterialCommunityIcons
                  name="play"
                  size={ui(36)}
                  color={colors.background}
                />
              </View>
            </Pressable>
          ) : (
            <View className="absolute inset-0 items-center justify-center">
              <Button
                icon="volume-high"
                label="Watch with sound"
                accessibilityLabel={`Watch video with sound: ${title}`}
                onPress={() => setTapped(true)}
                className="min-h-[44px] flex-row items-center justify-center gap-2 px-4 py-2"
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}
