import "server-only";
import { emailOn, isDemo, serviceUrl } from "./env";

export type Mail = { to: string; subject: string; body: string; link?: string; linkLabel?: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function html({ body, link, linkLabel }: Omit<Mail, "to" | "subject">) {
  const text = body.split("\n\n").map((p) => `<p style="margin:0 0 16px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const go = link ? `<p style="margin:24px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#151715;color:#fff;text-decoration:none;font-weight:600;padding:13px 20px;border-radius:10px">${esc(linkLabel || "Open")}</a></p>` : "";
  return `<!doctype html><html lang="en"><body style="margin:0;background:#f6f7f5;font:16px/1.5 'Helvetica Neue',Arial,sans-serif;color:#151715"><div style="max-width:520px;margin:0 auto;padding:32px 20px"><p style="margin:0 0 16px;font-weight:700;font-size:18px">SaloonBooking</p><div style="background:#fff;border:1px solid #e4e6e2;border-radius:12px;padding:28px">${text}${go}</div></div></body></html>`;
}

/** Hands one email to Resend. The key makes a repeated attempt count as the same email. */
export async function deliver(mail: Mail, key?: string): Promise<boolean> {
  try {
    const res = await fetch(serviceUrl("RESEND_URL", "https://api.resend.com/emails"), {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", ...(key && { "Idempotency-Key": key }) },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: mail.to, subject: mail.subject, text: [mail.body, mail.link].filter(Boolean).join("\n\n"), html: html(mail) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("An email was refused", res.status);
    return res.ok;
  } catch (e) {
    console.error("An email could not be sent", (e as Error).name);
    return false;
  }
}

export async function sendCode(email: string, code: string): Promise<{ sent: boolean; shown?: string }> {
  if (emailOn()) return { sent: await deliver({ to: email, subject: `${code} is your SaloonBooking code`, body: `Your code is ${code}. It works for ten minutes.\n\nIf you didn’t ask for it, ignore this email.` }) };
  return isDemo() ? { sent: true, shown: code } : { sent: false };
}
