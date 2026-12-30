import { getDb } from "@/db";
import { kick } from "@/lib/jobs";
import { settlePayment } from "@/lib/payments";
import { signedByStripe } from "@/lib/stripe";

/** Stripe calls this when a payment page is paid or runs out. The message is only a nudge: we ask Stripe itself what happened. */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const payload = await request.text();
  if (!secret || !signedByStripe(payload, request.headers.get("stripe-signature"), secret)) return new Response("Bad signature", { status: 400 });
  const event = JSON.parse(payload) as { type: string; data: { object: { id: string } } };
  if (event.type.startsWith("checkout.session.")) {
    await settlePayment(await getDb(), event.data.object.id);
    kick();
  }
  return new Response("ok");
}
