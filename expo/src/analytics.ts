import { usePathname } from "expo-router";
import { useEffect } from "react";
import { Dimensions, Platform } from "react-native";

// Public id (it ships in every web page anyway); +html.tsx uses it for the web script.
export const umamiWebsiteId = "09e4a97a-ec64-4ad4-bd12-a120e0698a57";

const umamiSendUrl = "https://cloud.umami.is/api/send";

// Umami reads the OS from the User-Agent, and RN's default one shows up as an unknown client.
function userAgent() {
  if (Platform.OS === "ios") {
    const version = String(Platform.Version).replace(/\./g, "_");
    return `Mozilla/5.0 (iPhone; CPU iPhone OS ${version} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 BamBoo/1.0`;
  }
  const release =
    (Platform.constants as { Release?: string }).Release ??
    String(Platform.Version);
  return `Mozilla/5.0 (Linux; Android ${release}) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 BamBoo/1.0`;
}

// Umami's session token; sent back so one app run counts as one visit.
let sessionCache: string | undefined;

function trackPageView(url: string) {
  const { width, height } = Dimensions.get("screen");
  fetch(umamiSendUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": userAgent(),
      ...(sessionCache ? { "x-umami-cache": sessionCache } : {}),
    },
    body: JSON.stringify({
      type: "event",
      payload: {
        website: umamiWebsiteId,
        hostname: `bamboo-${Platform.OS}`,
        url,
        title: "BamBoo",
        language: Intl.DateTimeFormat().resolvedOptions().locale,
        screen: `${Math.round(width)}x${Math.round(height)}`,
        referrer: "",
      },
    }),
  })
    .then((res) => (res.ok ? res.json() : undefined))
    .then((data: { cache?: string } | undefined) => {
      if (data?.cache) sessionCache = data.cache;
    })
    // Analytics must never break the app.
    .catch(() => {});
}

// Native page views; on web the Umami script in +html.tsx already tracks route changes.
export function useNativePageViews() {
  const pathname = usePathname();
  useEffect(() => {
    if (Platform.OS !== "web") trackPageView(pathname);
  }, [pathname]);
}
