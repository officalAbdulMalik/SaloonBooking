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
export const googleOn = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** The browser tests point these at a stand-in. A real site always talks to the real service. */
export const serviceUrl = (name: "STRIPE_URL" | "GOOGLE_URL" | "RESEND_URL", real: string) => (isDemo() && process.env[name]) || real;
