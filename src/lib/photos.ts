import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import type { Db, Tx } from "@/db";
import { images } from "@/db/schema";

export class PhotoError extends Error {}
const PREFIX = "/media/";

/** Redraws the photo as a smaller JPEG. That proves it is an image and drops hidden details such as where it was taken. */
export async function shrink(file: unknown, size = 1600): Promise<Uint8Array> {
  if (!(file instanceof File) || !file.size) throw new PhotoError("Choose a photo first.");
  if (file.size > 4_000_000) throw new PhotoError("That photo is too large. Try one under 4 MB.");
  try {
    const input = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000, failOn: "error" });
    const { format } = await input.metadata();
    if (!["jpeg", "png", "webp", "heif"].includes(format ?? "")) throw new Error("format");
    return await input.rotate().resize(size, size, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  } catch {
    throw new PhotoError("We couldn’t read that photo. Use a JPG, PNG or WebP.");
  }
}

export async function keepPhoto(db: Db | Tx, owner: { salonId: string } | { userId: string }, bytes: Uint8Array): Promise<string> {
  const [row] = await db.insert(images).values({ ...owner, bytes }).returning({ id: images.id });
  return PREFIX + row.id;
}

/** Forgets uploaded photos. Paths that aren’t uploads, or belong to someone else, are left alone. */
export async function dropPhotos(db: Db | Tx, owner: { salonId: string } | { userId: string }, paths: (string | null)[]) {
  const ids = paths.filter((p): p is string => Boolean(p?.startsWith(PREFIX))).map((p) => p.slice(PREFIX.length));
  if (ids.length) await db.delete(images).where(and(inArray(images.id, ids), "salonId" in owner ? eq(images.salonId, owner.salonId) : eq(images.userId, owner.userId)));
}
