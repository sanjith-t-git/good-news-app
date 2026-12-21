import type { Metadata, Viewport } from "next";
import { Lexend } from "next/font/google";
import { InstallInvite } from "@/components/install";
import { PushInvite } from "@/components/notify";
import { StampArrival } from "@/components/passport/arrival";
import { Start } from "@/components/start";
import { TabBar } from "@/components/tab-bar";
import "./globals.css";

const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Goody", template: "%s | Goody" },
  applicationName: "Goody",
  appleWebApp: { capable: true, title: "Goody", statusBarStyle: "black" },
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
 * their order, so it never jumps, and a refreshed Discover starts at the top like a new visit. The
 * chosen colors go on first, and the browser's offer to install the site is kept for later. */
const BEFORE = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.goodyInstall=e});try{var d=document.documentElement,t;try{t=JSON.parse(localStorage.getItem("goody.settings")||"{}").theme}catch(e){}d.dataset.theme=t==="dark"||t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";if(localStorage.getItem("goody.seen")||localStorage.getItem("goody.led")||location.pathname==="/reels"&&location.search)d.dataset.sorting="";var n=performance.getEntriesByType("navigation")[0];if(n&&n.type==="reload"&&location.pathname==="/"){d.dataset.top="";history.scrollRestoration="manual";addEventListener("load",function(){setTimeout(function(){history.scrollRestoration="auto"},200)})}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={lexend.variable} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BEFORE }} />
        <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
          <div className="flex-1">{children}</div>
          <TabBar />
          <InstallInvite />
          <StampArrival />
          <PushInvite />
          <Start />
        </div>
      </body>
    </html>
  );
}
