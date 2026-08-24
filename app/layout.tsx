import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

/**
 * Display face — docs/design.md. A grotesque with slightly irregular terminals
 * and a real width axis; carries "precise and playful" without a novelty face.
 * The `opsz` axis is requested explicitly so the variable font ships with it.
 */
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Sourced verbatim from docs/content.md — not invented.
  title: "Muhammad Awais Nadeem — Portfolio",
  description:
    "CS student at LUMS building web and mobile products, from a course-review platform to an ecommerce brand.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
