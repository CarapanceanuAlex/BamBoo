import {
  allowedReturnOrigins,
  isAllowedRedirect,
  isPackId,
  isPaidTier,
  mollieAmount,
  mollieAmountForPack,
} from "../../payments";
import { packById } from "../../shop";
import { tiers } from "../../tiers";

// Creates a Mollie payment for a tier's first month, or for a coin pack ({ pack }). Amount and description always come from the server tables. No webhookUrl: Mollie can't reach localhost, so the
// client polls GET /api/payments/<id> instead. Interim only: the real backend must create the payment for the
// authenticated user, set webhookUrl and do the upgrade itself (the client calling updateSubscription after
// "paid" can be faked).
// TODO: unauthenticated on purpose for now; the backend must require the Auth0 token and tie payments to the user.
export async function POST(request: Request) {
  const apiKey = process.env.MOLLIE_API_KEY;
  const profileId = process.env.MOLLIE_PROFILE_ID;
  // Organization access tokens must name the profile; API keys carry it already.
  if (
    !apiKey ||
    (apiKey.startsWith("access_") && !profileId?.startsWith("pfl_"))
  ) {
    // The org id (org_…) looks similar but Mollie answers 404 for it.
    console.error(
      "Mollie not configured: set MOLLIE_API_KEY, and MOLLIE_PROFILE_ID=pfl_… for an access token",
    );
    return Response.json(
      { error: "Payments are not configured." },
      { status: 500 },
    );
  }

  let body: { tier?: unknown; pack?: unknown; redirectUrl?: unknown };
  try {
    body = await request.json();
    if (typeof body !== "object" || body === null)
      throw new Error("Not an object");
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }
  // Exactly one of tier or pack.
  const forPack = body.pack !== undefined;
  if (forPack && body.tier !== undefined) {
    return Response.json(
      { error: "Choose a plan or a pack." },
      { status: 400 },
    );
  }
  if (forPack ? !isPackId(body.pack) : !isPaidTier(body.tier)) {
    return Response.json(
      { error: forPack ? "Unknown pack." : "Unknown plan." },
      { status: 400 },
    );
  }
  const { redirectUrl } = body;
  const item = isPackId(body.pack)
    ? {
        amount: mollieAmountForPack(body.pack),
        description: `BamBoo ${packById(body.pack).coins} coins (test)`,
        metadata: { pack: body.pack },
      }
    : isPaidTier(body.tier)
      ? {
          amount: mollieAmount(body.tier),
          description: `BamBoo ${tiers[body.tier].name} — first month (test)`,
          metadata: { tier: body.tier },
        }
      : null;
  if (!item) return Response.json({ error: "Unknown plan." }, { status: 400 });
  if (
    typeof redirectUrl !== "string" ||
    !isAllowedRedirect(
      redirectUrl,
      allowedReturnOrigins(process.env.PAYMENT_RETURN_ORIGINS),
    )
  ) {
    return Response.json({ error: "Invalid redirect URL." }, { status: 400 });
  }

  const badGateway = (message: string) =>
    Response.json({ error: message }, { status: 502 });
  let res: Response;
  try {
    res = await fetch("https://api.mollie.com/v2/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...item,
        redirectUrl,
        // testmode pins access tokens to test mode, so no real money can move.
        ...(apiKey.startsWith("access_") ? { profileId, testmode: true } : {}),
      }),
    });
  } catch {
    return badGateway("Payment service unreachable.");
  }
  if (!res.ok) {
    // Mollie's error says why (bad key, missing field…); log it server-side only, never the key.
    const err = (await res.json().catch(() => ({}))) as {
      detail?: unknown;
      field?: unknown;
    };
    console.error(
      "Mollie create payment failed",
      res.status,
      err.detail,
      err.field ?? "",
    );
    return badGateway("Could not start the payment.");
  }
  const payment = (await res.json()) as {
    id?: unknown;
    _links?: { checkout?: { href?: unknown } };
  };
  const checkoutUrl = payment._links?.checkout?.href;
  if (typeof payment.id !== "string" || typeof checkoutUrl !== "string") {
    return badGateway("Could not start the payment.");
  }
  return Response.json({ paymentId: payment.id, checkoutUrl });
}
