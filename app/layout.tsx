import type { Metadata, Viewport } from "next";
import { Archivo, Inter, JetBrains_Mono, Playfair_Display } from "next/font/google";
import Cursor from "@/components/cursor";
import { profile } from "@/lib/content";
import { siteUrl } from "@/lib/site";
import { token } from "@/lib/tokens";
import "./globals.css";

/**
 * The three faces from `docs/design.md`. Each is exposed as a CSS custom
 * property and consumed by name in `app/globals.css`; no component names a
 * font family, and there are no font links in <head> — next/font self-hosts
 * and inlines the @font-face rules.
 */
const archivo = Archivo({
  variable: "--font-display",
  subsets: ["latin"],
  // 600 for the name, 800 for the About beats and the work card headings.
  // Both are loaded because both are used: dropping 800 would leave the
  // browser synthesising it for the two sections that still want it.
  weight: ["600", "800"],
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  variable: "--font-signature",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

const inter = Inter({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

/**
 * Every string below is either the owner's own words from `lib/content.ts`
 * (transcribed from `docs/content.md`) or a word about the site itself.
 * Nothing about the owner is invented here — see CLAUDE.md.
 */
// No em dash: the title is user-facing copy (browser tab, search result).
const SITE_TITLE = `${profile.name} / Portfolio`;

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: SITE_TITLE,
    template: `%s / ${profile.name}`,
  },
  description: profile.oneLiner,
  applicationName: SITE_TITLE,
  authors: [{ name: profile.name }],
  creator: profile.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "profile",
    url: "/",
    siteName: SITE_TITLE,
    title: SITE_TITLE,
    description: profile.oneLiner,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: profile.oneLiner,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

/**
 * `theme-color` is read out of `app/globals.css` rather than written here, so
 * the browser chrome on a phone cannot drift from the page background.
 * `colorScheme: "dark"` tells the UA the site has no light theme.
 */
export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: token("--ink"),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${playfairDisplay.variable} ${inter.variable} ${jetbrainsMono.variable} antialiased`}
    >
      <body>
        <Cursor />
        {children}
      </body>
    </html>
  );
}
