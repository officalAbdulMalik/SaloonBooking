import type { Metadata, Viewport } from "next";
import "@fontsource-variable/instrument-sans/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SaloonBooking", template: "%s · SaloonBooking" },
  description: "See every salon’s day as one line. Green is open. Take a piece of it and you’re booked.",
};
export const viewport: Viewport = { themeColor: "#ffffff" };

// Everything here depends on who is signed in or on what is open right now.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-3 focus:text-white">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
