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
  title: "Sound Transit S700 PIMS",
  description:
    "Siemens S700 light rail vehicle Passenger Information Management System simulator showcasing exterior LED destination signs and interior LCD displays for Sound Transit Link 1 & 2 Lines.",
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
