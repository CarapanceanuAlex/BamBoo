import {
  embedOrigin,
  muteCommand,
  embedUrl,
  playerHtml,
  thumbnailFallbackUrl,
  thumbnailUrl,
  videoCredit,
} from "./videoEmbed";
import type { PostVideo } from "./types";

const yt: PostVideo = { provider: "youtube", videoId: "J1gFk8XM4i4" };
const fb: PostVideo = {
  provider: "facebook",
  href: "https://www.facebook.com/scmp/videos/finally-alone/907336576393347/",
  source: "SCMP",
};

describe("videoEmbed", () => {
  it("builds the privacy-friendly YouTube embed", () => {
    expect(embedUrl(yt)).toMatch(
      /^https:\/\/www\.youtube-nocookie\.com\/embed\/J1gFk8XM4i4\?/,
    );
  });
  it("mutes a YouTube autoplay only when asked", () => {
    expect(embedUrl(yt)).not.toContain("mute=1");
    expect(embedUrl(yt, { muted: true })).toContain("&mute=1");
  });
  it("makes the reel player controlless, looping and scriptable", () => {
    const url = embedUrl(yt, { muted: true, controls: false });
    expect(url).toContain("enablejsapi=1");
    expect(url).toContain("controls=0");
    expect(url).toContain("loop=1&playlist=J1gFk8XM4i4");
    expect(embedUrl(yt)).not.toContain("controls=0");
  });
  it("builds the IFrame API mute commands", () => {
    expect(JSON.parse(muteCommand(true))).toEqual({
      event: "command",
      func: "mute",
      args: [],
    });
    expect(JSON.parse(muteCommand(false)).func).toBe("unMute");
  });
  it("has no mute parameter for Facebook", () => {
    expect(embedUrl(fb, { muted: true })).not.toContain("mute");
  });
  it("builds the Facebook plugin URL with the encoded href", () => {
    const url = embedUrl(fb);
    expect(url).toContain("https://www.facebook.com/plugins/video.php?href=");
    expect(url).toContain(encodeURIComponent(fb.href));
    expect(url).toContain("show_text=false");
  });
  it("has a thumbnail for YouTube only", () => {
    expect(thumbnailUrl(yt)).toBe(
      "https://img.youtube.com/vi/J1gFk8XM4i4/hq720.jpg",
    );
    expect(thumbnailFallbackUrl(yt)).toBe(
      "https://img.youtube.com/vi/J1gFk8XM4i4/mqdefault.jpg",
    );
    expect(thumbnailUrl(fb)).toBeNull();
    expect(thumbnailFallbackUrl(fb)).toBeNull();
  });
  it("credits the source", () => {
    expect(videoCredit(yt)).toBe("Video: YouTube");
    expect(videoCredit(fb)).toBe("Video: SCMP on Facebook");
    expect(videoCredit({ provider: "facebook", href: fb.href })).toBe(
      "Video: Facebook",
    );
  });
  it("wraps the player in an iframe with escaped ampersands", () => {
    const html = playerHtml(yt, "#000000", { muted: true, controls: false });
    expect(html).toContain("<iframe");
    expect(html).toContain("background:#000000");
    expect(html).toContain("&amp;mute=1&amp;controls=0");
    expect(html).toContain("function cmd");
    expect(embedOrigin(fb)).toBe("https://www.facebook.com");
  });
});
