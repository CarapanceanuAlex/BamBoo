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

// Where the page in view goes when the feed changes: with its post, or to the next one left when that post is gone.
export function pageAfterChange(
  before: string[],
  after: string[],
  current: number,
): number {
  const index = after.indexOf(before[current]);
  if (index >= 0) return index;
  const left = before.slice(0, current).filter((id) => after.includes(id));
  return Math.min(left.length, Math.max(after.length - 1, 0));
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
