import { useEffect, useState } from "react";

import type { Gif } from "../gifsKlipy";

// Calls the server route src/app/api/gifs+api.ts; the Klipy key never reaches the client.
let enabled: Promise<boolean> | null = null;

// False only when the server answers 503 (no KLIPY_API_KEY): the GIF button hides for the session.
// A network error or any other failure is not remembered, so the next screen asks again.
export function gifsEnabled(): Promise<boolean> {
  enabled ??= fetch("/api/gifs")
    .then((res) => {
      if (res.status === 503) return false;
      if (!res.ok) throw new Error(`GIF check failed (${res.status})`);
      return true;
    })
    .catch(() => {
      enabled = null;
      return false;
    });
  return enabled;
}

// Empty query = trending. Rejects when the route fails.
export async function fetchGifs(
  query: string,
  customer: string,
  signal?: AbortSignal,
): Promise<Gif[]> {
  const params = new URLSearchParams({ q: query.trim(), customer });
  const res = await fetch(`/api/gifs?${params}`, { signal });
  if (!res.ok) throw new Error(`GIF request failed (${res.status})`);
  const data = (await res.json()) as { gifs?: unknown };
  return Array.isArray(data.gifs) ? (data.gifs as Gif[]) : [];
}

// Whether to show the GIF button; false until the server has answered.
export function useGifsEnabled(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let cancelled = false;
    gifsEnabled().then((value) => !cancelled && setOk(value));
    return () => {
      cancelled = true;
    };
  }, []);
  return ok;
}
