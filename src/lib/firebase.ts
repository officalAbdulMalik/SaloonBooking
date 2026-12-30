import "server-only";
import { createRemoteJWKSet, jwtVerify, UnsecuredJWT, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { firebaseConfig, firebaseEmulator } from "./env";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

/**
 * Who a Firebase sign-in belongs to, or null if it can't be trusted.
 * An address nobody has confirmed is turned away, because accounts here are matched by email.
 */
export async function whoIs(token: string, keys: JWTVerifyGetKey = googleKeys): Promise<{ email: string; name: string } | { unverified: true } | null> {
  const project = firebaseConfig()?.projectId;
  if (!project) return null;
  const rules = { issuer: `https://securetoken.google.com/${project}`, audience: project };
  let c: JWTPayload;
  try {
    // The emulator doesn't sign its tokens. It is only ever used with sample data.
    c = firebaseEmulator() ? UnsecuredJWT.decode(token, rules).payload : (await jwtVerify(token, keys, { ...rules, algorithms: ["RS256"], requiredClaims: ["exp", "iat", "sub", "auth_time"] })).payload;
  } catch {
    return null;
  }
  if (!c.sub || Number(c.auth_time) > Date.now() / 1000 + 60 || typeof c.email !== "string") return null;
  if (c.email_verified !== true) return { unverified: true };
  return { email: c.email.trim().toLowerCase(), name: typeof c.name === "string" ? c.name.trim().slice(0, 80) : "" };
}

/** Removes the sign-in itself. Firebase only allows it with a token from the last few minutes. True once it's gone. */
export async function removeSignIn(token: string): Promise<boolean> {
  const emulator = firebaseEmulator();
  const base = emulator ? `http://${emulator}/identitytoolkit.googleapis.com` : "https://identitytoolkit.googleapis.com";
  try {
    const res = await fetch(`${base}/v1/accounts:delete?key=${firebaseConfig()?.apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token }), signal: AbortSignal.timeout(10_000) });
    if (res.ok) return true;
    const said = ((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? "";
    if (said.startsWith("USER_NOT_FOUND")) return true; // an earlier try got this far
    console.error("Firebase account removal failed:", said || res.status);
  } catch (e) {
    console.error("Firebase account removal failed:", (e as Error).message);
  }
  return false;
}
