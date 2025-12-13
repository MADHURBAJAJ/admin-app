import type { Metadata } from "next";
import "./globals.css";

// ✅ Import local Geist fonts (no Google Fonts, no network calls)
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";

import AppLayout from "@/components/layout/AppLayout";

export const metadata: Metadata = {
  title: "Admin App",
  description: "Admin Panel",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} overflow-visible`}
    >
      <body className="antialiased overflow-visible">
        {/* Radix portals mount here */}
        <div id="radix-portal-root"></div>

        {/* Sidebar + Content */}
        <AppLayout>{children}</AppLayout>
      </body>
    </html>
  );
}
