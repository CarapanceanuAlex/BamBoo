import { useImperativeHandle, useRef, type Ref } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";

import { useAppTheme } from "../theme";
import type { PostVideo } from "../types";
import {
  embedOrigin,
  muteCommand,
  playerHtml,
  type VideoPlayerHandle,
} from "../videoEmbed";

// Native: the provider's official player inside a WebView (the web build uses VideoPlayer.web.tsx). Without `controls` the
// WebView takes no touches, so vertical swipes reach the page scroll; the app drives mute through `ref` (YouTube IFrame API,
// via the `cmd` function of the wrapper page).
export function VideoPlayer({
  video,
  title,
  muted = false,
  controls = true,
  ref,
}: {
  video: PostVideo;
  title: string;
  // Starts without sound (an autoplay the user did not ask for).
  muted?: boolean;
  controls?: boolean;
  ref?: Ref<VideoPlayerHandle>;
}) {
  const { colors } = useAppTheme();
  const web = useRef<WebView>(null);
  useImperativeHandle(ref, () => ({
    setMuted: (next) =>
      web.current?.injectJavaScript(
        `cmd(${JSON.stringify(muteCommand(next))});true;`,
      ),
  }));
  return (
    <View style={{ flex: 1, pointerEvents: controls ? "auto" : "none" }}>
      <WebView
        ref={web}
        accessibilityLabel={title}
        source={{
          html: playerHtml(video, colors.shadowDeep, { muted, controls }),
          baseUrl: embedOrigin(video),
        }}
        originWhitelist={["https://*"]}
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        scrollEnabled={controls}
        style={{ flex: 1, backgroundColor: colors.shadowDeep }}
      />
    </View>
  );
}
