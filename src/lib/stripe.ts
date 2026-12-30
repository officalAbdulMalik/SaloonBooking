import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { serviceUrl } from "./env";

/** The handful of Stripe calls the app makes. Money goes straight to the salon’s own Stripe account. */
const V2 = "2026-12-16.preview";

async function call<T>(method: "GET" | "POST", path: string, body?: URLSearchParams | object, key?: string): Promise<T> {
  const v2 = path.startsWith("/v2/");
  const res = await fetch(serviceUrl("STRIPE_URL", "https://api.stripe.com") + path, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      ...(v2 && { "Stripe-Version": V2 }),
      ...(body && { "Content-Type": v2 ? "application/json" : "application/x-www-form-urlencoded" }),
      ...(key && { "Idempotency-Key": key }),
    },
    body: body instanceof URLSearchParams ? body : body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Stripe ${method} ${path.split("?")[0]} answered ${res.status}: ${data?.error?.code ?? data?.error?.type ?? "unknown"}`);
  return data as T;
}

export type Checkout = { id: string; url: string | null; status: "open" | "complete" | "expired"; payment_status: "paid" | "unpaid" | "no_payment_required"; payment_intent: string | null; amount_total: number };

export const createCheckout = (o: { key: string; bookingId: string; ref: string; title: string; cents: number; account: string; email: string; expiresAt: Date; back: string }) =>
  call<Checkout>(
    "POST",
    "/v1/checkout/sessions",
    new URLSearchParams({
      mode: "payment",
      "payment_method_types[0]": "card",
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][product_data][name]": o.title,
      "line_items[0][price_data][unit_amount]": String(o.cents),
      "line_items[0][quantity]": "1",
      "payment_intent_data[transfer_data][destination]": o.account,
      "payment_intent_data[description]": `${o.title}, ${o.ref}`,
      client_reference_id: o.bookingId,
      customer_email: o.email,
      expires_at: String(Math.floor(o.expiresAt.getTime() / 1000)),
      success_url: `${o.back}?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: o.back,
    }),
    o.key,
  );
export const getCheckout = (id: string) => call<Checkout>("GET", `/v1/checkout/sessions/${encodeURIComponent(id)}`);
export const expireCheckout = (id: string) => call<Checkout>("POST", `/v1/checkout/sessions/${encodeURIComponent(id)}/expire`, new URLSearchParams());
/** Gives money back, all of it unless an amount is named. */
export const refund = (intent: string, paymentId: string, cents?: number | null) =>
  call<{ id: string; status: string }>("POST", "/v1/refunds", new URLSearchParams({ payment_intent: intent, reverse_transfer: "true", ...(cents && { amount: String(cents) }) }), `refund-${paymentId}`);

export const createAccount = (o: { salonId: string; name: string; email: string; country: string }) =>
  call<{ id: string }>(
    "POST",
    "/v2/core/accounts",
    {
      contact_email: o.email,
      display_name: o.name,
      dashboard: "express",
      identity: { country: o.country },
      defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
      configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
    },
    `account-${o.salonId}-${o.country}`,
  );
export const accountLink = (account: string, back: string, again: string) =>
  call<{ url: string }>("POST", "/v2/core/account_links", {
    account,
    use_case: { type: "account_onboarding", account_onboarding: { collection_options: { fields: "eventually_due" }, return_url: back, refresh_url: again } },
  });
export async function canReceive(account: string) {
  const a = await call<{ configuration?: { recipient?: { capabilities?: { stripe_balance?: { stripe_transfers?: { status?: string } } } } } }>("GET", `/v2/core/accounts/${encodeURIComponent(account)}?include[0]=configuration.recipient`);
  return a.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === "active";
}

/** Checks that a webhook really came from Stripe and is less than five minutes old. */
export function signedByStripe(payload: string, header: string | null, secret: string, now = Date.now()) {
  const parts = (header ?? "").split(",").map((p) => p.split("=", 2));
  const t = parts.find(([k]) => k === "t")?.[1];
  if (!t || !/^\d+$/.test(t) || Math.abs(now / 1000 - Number(t)) > 300) return false;
  const want = createHmac("sha256", secret).update(`${t}.${payload}`).digest();
  return parts.filter(([k]) => k === "v1").some(([, v]) => {
    const got = Buffer.from(v ?? "", "hex");
    return got.length === want.length && timingSafeEqual(got, want);
  });
}
