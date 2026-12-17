import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { ServiceWorker } from "@/components/service-worker";

export const metadata: Metadata = {
  title: "The King's Path",
  description: "An iron-mind progression app: five attributes, Coach-verified XP, honest levels, and a ledger that never flatters you.",
  applicationName: "The King's Path",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "The King's Path" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#0b0a09",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading request headers makes every page render per request, which is what
  // lets Next.js stamp the fresh CSP nonce from src/proxy.ts onto its scripts.
  // Without this the pages would be prerendered without a nonce and blocked.
  await headers();
  return (
    <html lang="en" data-anim="subtle">
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
