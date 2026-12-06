// Pure helpers for the BamBOOning reel pager.

// The page in view for a scroll offset: the nearest page, kept inside the list.
export function pageIndex(
  offsetY: number,
  pageHeight: number,
  count: number,
): number {
  if (pageHeight <= 0 || count <= 0) return 0;
  return Math.min(Math.max(Math.round(offsetY / pageHeight), 0), count - 1);
}

export const DOUBLE_TAP_MS = 300;

// A second tap soon after the first (`previous` is the time of the last tap, 0 = none).
export const isDoubleTap = (previous: number, now: number) =>
  previous > 0 && now - previous <= DOUBLE_TAP_MS;

// Only the page in view, on the focused tab, may hold a player; everything else shows its thumbnail, so nothing keeps playing.
export const isPageActive = (
  index: number,
  current: number,
  focused: boolean,
) => focused && index === current;

// The smallest box of the video's aspect ratio that covers a width x height page (centre it and clip the rest, like Reels).
export function coverSize(
  width: number,
  height: number,
  aspect = 16 / 9,
): { width: number; height: number } {
  return {
    width: Math.max(width, height * aspect),
    height: Math.max(height, width / aspect),
  };
}
