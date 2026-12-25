import { useEffect, useState } from "react";

import type { Gif } from "../gifsKlipy";
import { useSession } from "../state/session";
import { backendJSON } from ".";

type GetToken = () => Promise<string>;

// GIF search runs on the Go backend (GET /gifs); the Klipy key never reaches the client.
let enabled: Promise<boolean> | null = null;

// False when the backend has no Klipy key: the GIF button hides for the session.
// A failure is not an answer, so it is not remembered and the next screen asks again.
function gifsEnabled(getToken: GetToken): Promise<boolean> {
  enabled ??= getToken()
    .then((token) => backendJSON("/api/v1/gifs", token))
    .then((data) => (data as { enabled?: unknown } | null)?.enabled === true)
    .catch(() => {
      enabled = null;
      return false;
    });
  return enabled;
}

// Empty query = trending. Rejects when the backend fails.
export async function fetchGifs(
  query: string,
  accessToken: string,
  signal?: AbortSignal,
): Promise<Gif[]> {
  const params = new URLSearchParams({ q: query.trim() });
  const data = (await backendJSON(`/api/v1/gifs?${params}`, accessToken, {
    signal,
  })) as { gifs?: unknown } | null;
  return Array.isArray(data?.gifs) ? (data.gifs as Gif[]) : [];
}

// Whether to show the GIF button; false until the backend has answered.
export function useGifsEnabled(): boolean {
  const { getApiAccessToken } = useSession();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let cancelled = false;
    gifsEnabled(getApiAccessToken).then((value) => !cancelled && setOk(value));
    return () => {
      cancelled = true;
    };
  }, [getApiAccessToken]);
  return ok;
}
