import type { Metadata, Viewport } from "next";
import { Lexend } from "next/font/google";
import { InstallInvite } from "@/components/install";
import { PushInvite } from "@/components/notify";
import { StampArrival } from "@/components/passport/arrival";
import { Start } from "@/components/start";
import { Welcome } from "@/components/tour/welcome";
import { Menu } from "@/components/tab-bar";
import { SITE } from "@/lib/site";
import "./globals.css";

const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Goody", template: "%s | Goody" },
  applicationName: "Goody",
  appleWebApp: { capable: true, title: "Goody", statusBarStyle: "black" },
  description: "Follow hopeful news from around the world until it resolves.",
  openGraph: { siteName: "Goody", type: "website", title: "Goody", description: "Hopeful news from around the world, followed to the end." },
  twitter: { card: "summary_large_image" },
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
 * chosen colors and the view for wide screens (lib/layout.ts) go on first, and the browser's offer to install the site is kept for later. */
const BEFORE = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.goodyInstall=e});try{var d=document.documentElement,t;try{t=JSON.parse(localStorage.getItem("goody.settings")||"{}").theme}catch(e){}d.dataset.theme=t==="dark"||t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";if(localStorage.getItem("goody.seen")||localStorage.getItem("goody.led")||location.pathname==="/reels"&&location.search)d.dataset.sorting="";var v=localStorage.getItem("goody.view"),m=" and (min-height: 500px)";if(matchMedia("(min-width: 1000px)"+m).matches&&(v==="list"||v!=="grid"&&!matchMedia("(min-width: 1200px)"+m).matches))d.dataset.view="list";var n=performance.getEntriesByType("navigation")[0];if(n&&n.type==="reload"&&location.pathname==="/"){d.dataset.top="";history.scrollRestoration="manual";addEventListener("load",function(){setTimeout(function(){history.scrollRestoration="auto"},200)})}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={lexend.variable} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BEFORE }} />
        <div className="app">
          <div className="min-w-0 flex-1">{children}</div>
          <Menu />
          <InstallInvite />
          <StampArrival />
          <PushInvite />
          <Welcome />
          <Start />
        </div>
      </body>
    </html>
  );
}
