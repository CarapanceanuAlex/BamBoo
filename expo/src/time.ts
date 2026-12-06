// Compact age for Notes and profiles: "now", "5m", "2h", "3d".
export function timeAgo(iso: string, now: number = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

// Post and comment age as a phrase: "Just now", "2h ago".
export function timeAgoLabel(iso: string, now: number = Date.now()): string {
  const short = timeAgo(iso, now);
  return short === "now" ? "Just now" : `${short} ago`;
}
