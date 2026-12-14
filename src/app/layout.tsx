import type { Metadata, Viewport } from "next";
import { Figtree, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { RegisterSW } from "@/components/register-sw";

// Figtree: clear, friendly UI text that stays readable on small phones in sunlight.
// Bricolage Grotesque: sturdy display face for titles and money figures.
const body = Figtree({ variable: "--font-body", subsets: ["latin"] });
const display = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], weight: ["500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "BuildTrack",
  description: "Site, money, labour and progress tracking for construction",
  appleWebApp: { capable: true, title: "BuildTrack", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${body.variable} ${display.variable} antialiased`}>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
