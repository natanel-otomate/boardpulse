import type { Metadata } from "next";
import "./globals.css";
import Script from "next/script";

export const metadata: Metadata = {
  title: "BoardPulse",
  description:
    "Board-level discussion threads for Monday.com — persistent, threaded, real-time conversations scoped to your board.",
  applicationName: "BoardPulse",
  authors: [{ name: "BoardPulse" }],
  keywords: ["monday.com", "board", "discussion", "threads", "collaboration"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <head>
        <Script
          src="https://cdn.monday.com/apps-framework-sdk/1/monday-sdk-js.min.js"
          strategy="beforeInteractive"
        />
      </head>
      <body className="h-full min-h-screen bg-gray-50 text-gray-900 antialiased">
        <div className="flex h-full min-h-screen flex-col">
          {children}
        </div>
      </body>
    </html>
  );
}