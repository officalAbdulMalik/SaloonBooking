import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { serviceUrl, siteUrl } from "./env";

const random = () => randomBytes(32).toString("base64url");
export const newAttempt = () => ({ state: random(), nonce: random(), verifier: random() });
export type Attempt = ReturnType<typeof newAttempt>;
const back = () => `${siteUrl()}/auth/google/callback`;

export const googlePage = (a: Attempt) =>
  `${serviceUrl("GOOGLE_URL", "https://accounts.google.com/o/oauth2/v2/auth")}?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    response_type: "code",
    scope: "openid email profile",
    redirect_uri: back(),
    state: a.state,
    nonce: a.nonce,
    code_challenge: createHash("sha256").update(a.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  })}`;

type Claims = { iss: string; aud: string; exp: number; nonce?: string; email?: string; email_verified?: boolean; hd?: string; name?: string };

/** Google only vouches for addresses it runs itself: Gmail, and company domains on Google Workspace. */
export function readClaims(c: Claims, nonce: string, now = Date.now()): { email: string; name: string } | null {
  if (!["https://accounts.google.com", "accounts.google.com"].includes(c.iss) || c.aud !== process.env.GOOGLE_CLIENT_ID || c.exp * 1000 < now || c.nonce !== nonce) return null;
  const email = c.email?.trim().toLowerCase();
  if (!email || c.email_verified !== true || !(email.endsWith("@gmail.com") || c.hd)) return null;
  return { email, name: (c.name ?? "").trim().slice(0, 80) };
}

/** Swaps the code for who it belongs to. The answer comes straight from Google over TLS, so its signature needs no separate check. */
export async function whoIs(code: string, a: Attempt) {
  const res = await fetch(serviceUrl("GOOGLE_URL", "https://oauth2.googleapis.com/token"), {
    method: "POST",
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: back(), grant_type: "authorization_code", code_verifier: a.verifier }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const { id_token } = (await res.json()) as { id_token?: string };
  try {
    return readClaims(JSON.parse(Buffer.from(id_token!.split(".")[1], "base64url").toString()), a.nonce);
  } catch {
    return null;
  }
}
