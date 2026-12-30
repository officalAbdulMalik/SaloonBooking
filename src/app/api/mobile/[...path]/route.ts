import { currentUser } from "@/lib/auth";
import { MISSING, SIGN_IN, view } from "@/lib/mobile";

/** Everything the phone app reads. See src/lib/mobile.ts for what each address answers. */
export async function GET(req: Request, { params }: RouteContext<"/api/mobile/[...path]">) {
  const out = await view((await params).path, await currentUser(), new URL(req.url).searchParams);
  const headers = { "Cache-Control": "no-store" };
  if (out === SIGN_IN) return Response.json({ error: "Sign in first." }, { status: 401, headers });
  if (out === MISSING) return Response.json({ error: "That isn’t here any more." }, { status: 404, headers });
  return Response.json(out, { headers });
}
