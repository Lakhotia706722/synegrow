import type { Metadata } from "next";
import { Inter, Sora } from "next/font/google";
import { siteMetadata } from "@/config/brand";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ClientProviders } from "@/components/shared/client-providers";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = siteMetadata;

/**
 * Applies the saved theme before the first paint (see Next's "preventing flash
 * before hydration" guide). The server renders dark, the brand default; a
 * saved "light" choice removes the class before anything is shown.
 */
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");if(t==="light")document.documentElement.classList.remove("dark");else if(t==="dark")document.documentElement.classList.add("dark")}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${sora.variable} h-full antialiased dark`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <TooltipProvider>
          {children}
        </TooltipProvider>
        <ClientProviders />
      </body>
    </html>
  );
}
