import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  title: { default: "Yölçi admin", template: "%s · Yölçi admin" },
  description: "Yölçi operations: drivers, cars, journeys, bookings, payments and complaints.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#E94700" };

/**
 * Runs before first paint: the interface language (saved, else the browser's: en / uz / ru), and
 * light or dark. Both go on <html> here rather than in a component, so the page never paints the
 * wrong language or flashes white before an operator's saved dark theme arrives.
 */
const BOOT_SCRIPT = `(function(){var d=document.documentElement;try{var l=localStorage.getItem("yolci.lang");if(l==="ru"){l="uz";localStorage.setItem("yolci.lang","uz")}if(!l){var n=(navigator.languages||[navigator.language||""]).join(",").toLowerCase();l=/(^|,)(uz|ru)/.test(n)?"uz":"en"}if(l==="en"||l==="uz")d.lang=l;var t=localStorage.getItem("yolci.theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme:dark)").matches))d.classList.add("dark")}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${manrope.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      {/* No shell here: the admin draws its own rail and bar full-bleed, and the two small
          pages that are not the admin centre themselves. */}
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
