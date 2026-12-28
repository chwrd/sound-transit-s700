import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sound Transit Link Light Rail Display Mockup (Series 1 & Series 2)",
  description:
    "Fleet-accurate Sound Transit Link light rail passenger information display simulator for Series 2 (Siemens S700: PIMS & Classic) and Series 1 (Kinkisharyo: Original & E-Suite), plus station Platform PIMS.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="h-full w-full overflow-hidden bg-[#070a0f] text-slate-100 font-sans">
        {children}
      </body>
    </html>
  );
}
