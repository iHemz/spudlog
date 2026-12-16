import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { OfflineLinks } from "@/components/app/OfflineLinks";
import { ServiceWorker } from "@/components/app/ServiceWorker";
import "./globals.css";

// Self-hosted at build time: no request to Google from the rig. Not
// preloaded: the service worker saves every file a page's HTML names before
// the page is ready offline, and the fonts are not needed for that. They load
// from the stylesheet instead and are cached on first use.
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
  preload: false,
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: { default: "Spudlog", template: "%s · Spudlog" },
  description:
    "Daily drilling reports, NPT and planned vs actual depth for well engineering teams, in place of the Excel workbook.",
};

export const viewport: Viewport = { themeColor: "#0e1621" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full antialiased ${plexSans.variable} ${plexMono.variable}`}>
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        {children}
        <ServiceWorker />
        <OfflineLinks />
        {/* Anonymous page views, no cookies; only sends on Vercel deployments. */}
        <Analytics />
      </body>
    </html>
  );
}
