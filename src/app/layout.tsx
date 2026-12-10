import type { Metadata, Viewport } from "next";
import { LaunchToPos } from "@/components/LaunchToPos";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tentpole",
  description: "Tentpole — POS, kitchen and back office for Blue Tent Burgers & Shakes",
  applicationName: "Tentpole",
  appleWebApp: { capable: true, title: "Tentpole", statusBarStyle: "default" },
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
