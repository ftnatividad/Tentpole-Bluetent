import type { Metadata, Viewport } from "next";
import { LaunchToPos } from "@/components/LaunchToPos";
import "./globals.css";

export const metadata: Metadata = {
  title: "Blue Tent POS",
  description: "Blue Tent Burgers & Shakes — POS, kitchen and admin",
  applicationName: "Blue Tent",
  appleWebApp: { capable: true, title: "Blue Tent", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#f5f1ea",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-canvas text-ink">
        <LaunchToPos />
        {children}
      </body>
    </html>
  );
}
