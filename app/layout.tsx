import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Football.ai",
  description:
    "Prompt bilan o'ynaladigan futbol — o'quvchilar kod bilan qo'shilib, 2 jamoada AI buyruqlari bilan o'ynaydi.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="uz">
      <body>{children}</body>
    </html>
  );
}
