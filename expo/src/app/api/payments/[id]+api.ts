import {
  mapMollieStatus,
  packFromMetadata,
  tierFromMetadata,
} from "../../../payments";

// TODO: unauthenticated on purpose for now; the backend must require the Auth0 token and tie payments to the user.
// The tier or pack comes from the metadata stored at creation, never from the client.
export async function GET(_request: Request, { id }: Record<string, string>) {
  const apiKey = process.env.MOLLIE_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "Payments are not configured." },
      { status: 500 },
    );
  }
  // Mollie ids look like tr_xxxx; anything else never reaches the upstream URL.
  if (!/^tr_[A-Za-z0-9]+$/.test(id ?? "")) {
    return Response.json({ error: "Unknown payment." }, { status: 404 });
  }

  const badGateway = (message: string) =>
    Response.json({ error: message }, { status: 502 });
  let res: Response;
  try {
    // Access tokens only see test payments when asked for them.
    const query = apiKey.startsWith("access_") ? "?testmode=true" : "";
    res = await fetch(`https://api.mollie.com/v2/payments/${id}${query}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
  } catch {
    return badGateway("Payment service unreachable.");
  }
  if (res.status === 404) {
    return Response.json({ error: "Unknown payment." }, { status: 404 });
  }
  if (!res.ok) return badGateway("Could not check the payment.");
  const payment = (await res.json()) as {
    status?: unknown;
    metadata?: unknown;
  };
  return Response.json({
    status: mapMollieStatus(payment.status),
    tier: tierFromMetadata(payment.metadata),
    pack: packFromMetadata(payment.metadata),
  });
}
