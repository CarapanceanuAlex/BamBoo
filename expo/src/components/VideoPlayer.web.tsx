import { useImperativeHandle, useRef, type Ref } from "react";

import { useAppTheme } from "../theme";
import type { PostVideo } from "../types";
import {
  embedOrigin,
  embedUrl,
  muteCommand,
  type VideoPlayerHandle,
} from "../videoEmbed";

// Web: the provider's official player in an iframe. Without `controls` it ignores touches and wheel, so the page scroll and
// swipes keep working over it; the app drives mute through `ref` (YouTube IFrame API).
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
  const frame = useRef<HTMLIFrameElement>(null);
  useImperativeHandle(ref, () => ({
    setMuted: (next) =>
      frame.current?.contentWindow?.postMessage(
        muteCommand(next),
        embedOrigin(video),
      ),
  }));
  return (
    <iframe
      ref={frame}
      src={embedUrl(video, { muted, controls })}
      title={title}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      style={{
        border: 0,
        width: "100%",
        height: "100%",
        background: colors.shadowDeep,
        pointerEvents: controls ? "auto" : "none",
      }}
    />
  );
}
