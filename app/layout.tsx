import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Football.ai",
  description:
    "Prompt bilan o'ynaladigan futbol — o'quvchilar kod bilan qo'shilib, 2 jamoada AI buyruqlari bilan o'ynaydi.",
};

// Telefon o'yin uchun: pinch-zoom o'chirilgan (boshqaruv paytida tasodifan
// kattalashtirib yubormaslik uchun), notch/kesim uchun viewport-fit=cover.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0a1220",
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
