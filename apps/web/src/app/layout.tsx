import type { Metadata, Viewport } from "next";
import { Lexend, Source_Sans_3 } from "next/font/google";
import { GeistMono } from "geist/font/mono";

import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Both fonts carry the ₦ sign only in their latin-ext subset, so it must be
// loaded too, or the naira falls back to another font (checked 5 Dec 2026).
const lexend = Lexend({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
  variable: "--font-lexend",
  display: "swap",
});

const sourceSans = Source_Sans_3({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600", "700"],
  variable: "--font-source-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Kolopot — savings circles on Solana",
  description:
    "Ajo / Esusu savings circles run from your group chat. The pot sits in a Solana program, not with a collector.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Same as --background in globals.css (light / dark).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf6f1" },
    { media: "(prefers-color-scheme: dark)", color: "#120f0c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sourceSans.variable} ${lexend.variable} ${GeistMono.variable} h-full`}
    >
      <body className="flex min-h-full flex-col font-sans">
        {children}
        {/* One Toaster for the whole app — call toast() from any client component */}
        <Toaster />
      </body>
    </html>
  );
}
