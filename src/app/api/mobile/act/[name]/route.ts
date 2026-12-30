import { deleteAccount } from "@/actions/auth";
import * as customer from "@/actions/customer";
import * as panel from "@/actions/panel";
import { appToken } from "@/lib/auth";

type Result = { error?: string; ok?: string } | void;
type Act = (form: FormData) => Promise<Result>;
const form = (act: (was: object, form: FormData) => Promise<Result>): Act => (f) => act({}, f);

/** The phone app does things through the same actions as the website, so every rule is checked in one place. */
const ACTS: Record<string, Act> = {
  save: (f) => customer.toggleSaved(f.get("kind") as "salon" | "look", String(f.get("key"))),
  "delete-account": (f) => deleteAccount(String(f.get("token"))),
  book: form(customer.book),
  drop: customer.dropMine,
  cancel: form(customer.cancelMine),
  move: form(customer.moveMine),
  review: form(customer.review),
  tip: form(customer.leaveTip),
  "waitlist-join": form(customer.joinWaitlist),
  "waitlist-leave": customer.leaveWaitlist,
  "waitlist-answer": form(customer.answer),
  profile: form(customer.saveProfile),
  hair: form(customer.saveHair),
  prefs: form(customer.savePrefs),
  photo: form(customer.savePhoto),
  contact: form(customer.contact),
  "chat-open": customer.startChat,
  "chat-send": form(customer.sendMessage),
  invite: form(customer.answerInvite),
  "staff-visit": form(panel.setVisit),
  "staff-move": form(panel.moveVisit),
  "staff-book": form(panel.deskBooking),
  "staff-block": form(panel.blockTime),
  "staff-unblock": panel.unblock,
  "staff-offer": form(panel.offerGap),
  "staff-notes": form(panel.saveNotes),
  "staff-hours": form(panel.saveStylist),
  "staff-rules": form(panel.saveRules),
  "staff-remove": form(panel.removeStylist),
  "staff-service": form(panel.saveService),
  "staff-service-remove": panel.removeService,
  "staff-page": form(panel.savePage),
  "staff-photo": form(panel.salonPhoto),
  "staff-invite": form(panel.inviteStylist),
  "staff-login-end": panel.endLogin,
  "staff-deposit": form(panel.saveDeposit),
  "staff-stripe": form(panel.connectStripe),
  "staff-chat-open": panel.chatWith,
  "staff-chat-send": form(panel.reply),
};
const LIMIT = 5_000_000;

/** Actions finish by sending a browser somewhere. The app gets that address instead, and decides which screen it means. */
function sentTo(e: unknown): string | null {
  const digest = (e as { digest?: unknown })?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT;") ? digest.split(";").slice(2, -2).join(";") : null;
}

export async function POST(req: Request, { params }: RouteContext<"/api/mobile/act/[name]">) {
  const { name } = await params;
  if (!Object.hasOwn(ACTS, name)) return Response.json({ error: "Update the app to do this." }, { status: 404 });
  // The session has to come in the header. A cookie alone never counts here, so another site can't act for someone.
  if (name !== "contact" && !(await appToken())) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > LIMIT) return Response.json({ error: "That photo is too large. Try one under 4 MB." }, { status: 413 });
  let body: FormData;
  try {
    body = await req.formData();
  } catch {
    return Response.json({ error: "That didn’t arrive in one piece. Try again." }, { status: 400 });
  }
  try {
    const out = await ACTS[name](body);
    return Response.json(out ?? {}, { status: out?.error ? 422 : 200 });
  } catch (e) {
    const to = sentTo(e);
    if (to === null) throw e;
    if (to.startsWith("/sign-in")) return Response.json({ error: "Sign in first." }, { status: 401 });
    return Response.json({ to });
  }
}
