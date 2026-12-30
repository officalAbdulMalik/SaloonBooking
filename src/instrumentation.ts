/** Starts the once-a-minute background work on servers that keep running. Hosts that don't can call /api/cron instead. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL || process.env.NEXT_PHASE === "phase-production-build") return;
  const { runJobs } = await import("./lib/jobs");
  const tick = () => runJobs().catch((e) => console.error("Background work failed:", e));
  setTimeout(tick, 10_000).unref();
  setInterval(tick, 60_000).unref();
}
