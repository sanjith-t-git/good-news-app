import type { Metadata, Viewport } from "next";
import { Lexend } from "next/font/google";
import { TabBar } from "@/components/tab-bar";
import "./globals.css";

const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Goody", template: "%s | Goody" },
  description: "Follow hopeful news from around the world until it resolves.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#13241b" },
    { media: "(prefers-color-scheme: dark)", color: "#0c120e" },
  ],
};

/** Runs before anything is drawn. A returning reader's list is kept out of sight until it is in
 * their order, so it never jumps, and a refreshed Discover starts at the top like a new visit. */
const BEFORE = `try{var d=document.documentElement;if(localStorage.getItem("goody.seen")||localStorage.getItem("goody.led"))d.dataset.sorting="";var n=performance.getEntriesByType("navigation")[0];if(n&&n.type==="reload"&&location.pathname==="/"){d.dataset.top="";history.scrollRestoration="manual";addEventListener("load",function(){setTimeout(function(){history.scrollRestoration="auto"},200)})}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={lexend.variable} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BEFORE }} />
        <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
          <div className="flex-1">{children}</div>
          <TabBar />
        </div>
      </body>
    </html>
  );
}
