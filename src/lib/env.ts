/** Sample data and on-screen sign-in codes. On while developing, off on a real site. */
export const isDemo = () => process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "1";

export const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
