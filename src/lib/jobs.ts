import "server-only";
import { after } from "next/server";
import { getDb } from "@/db";
import { sweepHolds } from "./booking";
import { paymentsOn } from "./env";
import { flushOutbox, nudgeTrims, remind } from "./notices";
import { checkOpenPayments, sendRefunds } from "./payments";

const box = globalThis as unknown as { __jobs?: Promise<void> };

async function run() {
  const db = await getDb();
  const steps: [string, () => Promise<unknown>][] = [
    ["payments", async () => { if (paymentsOn()) { await checkOpenPayments(db); await sendRefunds(db); } }],
    ["visits", () => sweepHolds(db)],
    ["reminders", () => remind(db)],
    ["trims", () => nudgeTrims(db)],
    ["emails", () => flushOutbox(db)],
  ];
  // One step failing must not hold up the others.
  for (const [name, step] of steps) await step().catch((e) => console.error(`Background step "${name}" failed:`, e));
}

/** Everything that has to happen without anyone clicking. Runs once a minute, and again after changes. */
export const runJobs = () => (box.__jobs ??= run().finally(() => { box.__jobs = undefined; }));

/** Sends emails and refunds straight after an action instead of waiting for the next minute. */
export const kick = () =>
  after(async () => {
    const db = await getDb();
    if (paymentsOn()) await sendRefunds(db);
    await flushOutbox(db);
  });
