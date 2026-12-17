import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-geist-mono",
});

const geistSans = localFont({
  src: [
    { path: "../fonts/Geist-Regular.ttf", weight: "400", style: "normal" },
    { path: "../fonts/Geist-Medium.ttf", weight: "500", style: "normal" },
    { path: "../fonts/Geist-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "../fonts/Geist-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-geist-sans",
  display: "swap",
  fallback: ["Segoe UI", "Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: "dtrader-trend-meter",
  description: "Đồng hồ xu hướng XAUUSD theo thời gian thực cho scalp M5, M15 và H1.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={`dark ${geistSans.variable} ${geistMono.variable}`}>
      <body className={`${geistSans.className} min-h-svh bg-background text-foreground antialiased tabular-nums`}>{children}</body>
    </html>
  );
}
