import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ViralLens — Answers with evidence",
  description: "Ask your PDFs. See the exact page behind every answer.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
