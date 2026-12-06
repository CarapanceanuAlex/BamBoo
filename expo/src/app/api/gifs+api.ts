import { customerId, normalizeGif } from "../../gifsKlipy";

// Klipy GIF API: https://docs.klipy.com/gifs-api/gifs-search-api and .../gifs-trending-api.
// The key (KLIPY_API_KEY) is part of the request path, so it only ever lives on the server.
const BASE_URL = "https://api.klipy.com/api/v1";
const PER_PAGE = 24;
const MAX_QUERY = 100;

// GET /api/gifs                      -> 200 {enabled:true} or 503 (key missing): the app hides the GIF button on 503
// GET /api/gifs?q=&customer=   -> 200 {gifs}; empty q = trending
export async function GET(request: Request) {
  const apiKey = process.env.KLIPY_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "GIFs are not configured." },
      { status: 503 },
    );
  }
  const params = new URL(request.url).searchParams;
  if (!params.has("q")) {
    return Response.json({ enabled: true });
  }

  const q = (params.get("q") ?? "").trim().slice(0, MAX_QUERY);
  const customer = params.get("customer");
  const query = new URLSearchParams({
    page: "1",
    per_page: String(PER_PAGE),
    content_filter: "high",
    format_filter: "gif",
  });
  if (q) query.set("q", q);
  if (customer) query.set("customer_id", await customerId(customer));

  let res: Response;
  try {
    res = await fetch(
      `${BASE_URL}/${encodeURIComponent(apiKey)}/gifs/${q ? "search" : "trending"}?${query}`,
    );
  } catch {
    console.error("gifs: Klipy request failed");
    return Response.json({ error: "GIFs failed to load." }, { status: 502 });
  }
  if (!res.ok) {
    console.error(`gifs: Klipy returned ${res.status}`);
    return Response.json({ error: "GIFs failed to load." }, { status: 502 });
  }

  try {
    const body = (await res.json()) as {
      data?: { data?: unknown[] };
    };
    const gifs = (body.data?.data ?? []).flatMap((item) => {
      const gif = normalizeGif(item);
      return gif ? [gif] : [];
    });
    return Response.json({ gifs });
  } catch {
    console.error("gifs: Klipy sent an unreadable response");
    return Response.json({ error: "GIFs failed to load." }, { status: 502 });
  }
}
