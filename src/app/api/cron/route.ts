import { createHash, timingSafeEqual } from "node:crypto";
import { runJobs } from "@/lib/jobs";

const sha = (s: string) => createHash("sha256").update(s).digest();

/** For hosts where nothing runs between requests. Call it every minute or so with the secret. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(sha(request.headers.get("authorization") ?? ""), sha(`Bearer ${secret}`))) return new Response("Not allowed", { status: 401 });
  await runJobs();
  return new Response("Done");
}
