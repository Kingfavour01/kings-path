import type { Metadata, Viewport } from "next";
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-anim="subtle">
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
