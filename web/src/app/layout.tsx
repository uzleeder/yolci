import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  title: { default: "Yölçi admin", template: "%s · Yölçi admin" },
  description: "Yölçi operations: drivers, cars, journeys, bookings, payments and complaints.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#1769E8" };

/** Runs before first paint: the interface language (saved, else the browser's: en / uz / ru). */
const BOOT_SCRIPT = `(function(){var d=document.documentElement;try{var l=localStorage.getItem("yolci.lang");if(!l){var n=(navigator.languages||[navigator.language||""]).join(",").toLowerCase();l=/(^|,)uz/.test(n)?"uz":/(^|,)ru/.test(n)?"ru":"en"}if(l==="en"||l==="uz"||l==="ru")d.lang=l}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${manrope.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-3 py-6 sm:px-6">
          {children}
        </main>
      </body>
    </html>
  );
}
