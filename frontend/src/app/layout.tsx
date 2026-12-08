import type { Metadata, Viewport } from "next";
import { THEME } from "@/theme/config";
import { fontVariables } from "@/theme/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quantum Secret Sharing",
  description: "Encrypt a PDF with AES-256-GCM and share its key between participants with GHZ-based quantum secret sharing.",
};

export const viewport: Viewport = {
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-look={THEME} className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
