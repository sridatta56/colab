import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: process.env.PLATFORM_NAME ?? "EduPlatform",
  description: "Run your coaching institute online: courses, live classes, tests and payments.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
