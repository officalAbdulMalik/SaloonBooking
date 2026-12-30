/** Sample data and on-screen sign-in codes. On while developing, off on a real site. */
export const isDemo = () => process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "1";

export const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/** Where links in emails and payment pages lead. Never taken from the request, which a stranger could forge. */
export const siteUrl = () =>
  (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");

export const emailOn = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const paymentsOn = () => Boolean(process.env.STRIPE_SECRET_KEY);

/** The browser tests point these at a stand-in. A real site always talks to the real service. */
export const serviceUrl = (name: "STRIPE_URL" | "RESEND_URL", real: string) => (isDemo() && process.env[name]) || real;

/** The Firebase project that signs people in. These values are public: every visitor's browser receives them. */
const PROJECT = { projectId: "saloonbooking-386e5c", apiKey: "AIzaSyB4JUf3Eq_AiJXCVz-TYiIVyIUERyzU6h0", authDomain: "saloonbooking-386e5c.firebaseapp.com", appId: "1:205393783619:web:4fc64e1dd895ae421f5df6" };
export type FirebaseConfig = typeof PROJECT;
export const firebaseConfig = (): FirebaseConfig | null => {
  const id = process.env.FIREBASE_PROJECT_ID;
  const c = id ? { projectId: id, apiKey: process.env.FIREBASE_API_KEY ?? "", authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${id}.firebaseapp.com`, appId: process.env.FIREBASE_APP_ID ?? "" } : PROJECT;
  return c.projectId && c.apiKey ? c : null;
};

/** Address of a local stand-in for Firebase, used by the browser tests. Ignored on a real site. */
export const firebaseEmulator = () => (isDemo() && process.env.FIREBASE_AUTH_EMULATOR_HOST) || null;
