import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { OfflineLinks } from "@/components/app/OfflineLinks";
import { ServiceWorker } from "@/components/app/ServiceWorker";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Spudlog", template: "%s · Spudlog" },
  description:
    "Daily drilling reports, NPT and planned vs actual depth for well engineering teams, in place of the Excel workbook.",
};

export const viewport: Viewport = { themeColor: "#ea580c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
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
