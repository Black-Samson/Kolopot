import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";

import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kolopot — savings circles on Solana",
  description:
    "Ajo / Esusu savings circles run from your group chat. The pot sits in a Solana program, not with a collector.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f8f6f1",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} h-full`}>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        {/* One Toaster for the whole app — call toast() from any client component */}
        <Toaster />
      </body>
    </html>
  );
}
