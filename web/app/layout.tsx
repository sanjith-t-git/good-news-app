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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={lexend.variable}>
      <body>
        <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
          <div className="flex-1">{children}</div>
          <TabBar />
        </div>
      </body>
    </html>
  );
}
