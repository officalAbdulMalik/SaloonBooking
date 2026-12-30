import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { images } from "@/db/schema";

/** Uploaded photos. A new upload gets a new address, so browsers can keep these for good. */
export async function GET(_: Request, { params }: RouteContext<"/media/[id]">) {
  const id = z.uuid().safeParse((await params).id);
  const [row] = id.success ? await (await getDb()).select({ bytes: images.bytes }).from(images).where(eq(images.id, id.data)) : [];
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.bytes), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
}
