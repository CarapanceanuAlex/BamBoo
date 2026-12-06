import type { PostVideo } from "./types";

// Official players only; nothing is downloaded or re-hosted.
type EmbedOptions = {
  // Starts without sound (an autoplay the user did not ask for; browsers require it too).
  muted?: boolean;
  // false = the reel look: no controls, loops, and the app drives mute through the IFrame API (enablejsapi).
  controls?: boolean;
};

// YouTube IFrame Player parameters: https://developers.google.com/youtube/player_parameters
export function embedUrl(
  video: PostVideo,
  { muted = false, controls = true }: EmbedOptions = {},
): string {
  if (video.provider === "youtube") {
    const id = encodeURIComponent(video.videoId);
    const params = `autoplay=1&playsinline=1&rel=0&enablejsapi=1${muted ? "&mute=1" : ""}${controls ? "" : `&controls=0&loop=1&playlist=${id}`}`;
    return `https://www.youtube-nocookie.com/embed/${id}?${params}`;
  }
  // The Facebook plugin has no mute parameter, so it is never autoplayed (only on "Watch with sound").
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(video.href)}&show_text=false&autoplay=true`;
}

// What the app can do to a playing video from outside (YouTube only): the player components expose it as a ref.
export type VideoPlayerHandle = { setMuted: (muted: boolean) => void };

// The IFrame API command (postMessage payload) for mute / unmute; needs enablejsapi=1.
export const muteCommand = (muted: boolean) =>
  JSON.stringify({
    event: "command",
    func: muted ? "mute" : "unMute",
    args: [],
  });

// Facebook has no public thumbnail, so it gets a styled placeholder (null). hq720 is 16:9; hqdefault is 4:3 with black bars.
export function thumbnailUrl(video: PostVideo): string | null {
  return video.provider === "youtube"
    ? `https://img.youtube.com/vi/${encodeURIComponent(video.videoId)}/hq720.jpg`
    : null;
}

// For a video without an hq720 picture (the image fails to load): the 16:9 medium one every video has.
export function thumbnailFallbackUrl(video: PostVideo): string | null {
  return video.provider === "youtube"
    ? `https://img.youtube.com/vi/${encodeURIComponent(video.videoId)}/mqdefault.jpg`
    : null;
}

export const videoCredit = (video: PostVideo) =>
  video.provider === "youtube"
    ? "Video: YouTube"
    : video.source
      ? `Video: ${video.source} on Facebook`
      : "Video: Facebook";

// Where the native WebView pretends to be, so the player sees a real origin (YouTube refuses embeds without one).
export const embedOrigin = (video: PostVideo) =>
  video.provider === "youtube"
    ? "https://www.youtube-nocookie.com"
    : "https://www.facebook.com";

// A page holding only the player, for the native WebView; `cmd(json)` forwards a command to the player (see muteCommand).
export function playerHtml(
  video: PostVideo,
  background: string,
  options: EmbedOptions = {},
): string {
  const src = embedUrl(video, options).replace(/&/g, "&amp;");
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:${background}}iframe{border:0;width:100%;height:100%}</style></head><body><iframe id="p" src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe><script>function cmd(m){document.getElementById("p").contentWindow.postMessage(m,"${embedOrigin(video)}")}</script></body></html>`;
}
