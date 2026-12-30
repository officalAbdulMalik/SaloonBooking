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
