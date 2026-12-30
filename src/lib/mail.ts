import "server-only";
import { isDemo } from "./env";

export async function sendCode(email: string, code: string): Promise<{ sent: boolean; shown?: string }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (key && from) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: email, subject: `${code} is your SaloonBooking code`, text: `Your code is ${code}. It works for ten minutes.\n\nIf you didn't ask for it, ignore this email.` }),
    });
    if (res.ok) return { sent: true };
    console.error("Sign-in email failed", res.status);
    return { sent: false };
  }
  return isDemo() ? { sent: true, shown: code } : { sent: false };
}
