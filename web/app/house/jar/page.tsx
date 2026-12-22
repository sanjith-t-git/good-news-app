import type { Metadata } from "next";
import { Caveat } from "next/font/google";
import { notFound } from "next/navigation";
import { Jar } from "@/components/jar/jar";
import { PageSlide } from "@/components/page-slide";
import { HOUSE_OPEN } from "@/lib/house-open";

// The handwriting on the letters.
const hand = Caveat({ subsets: ["latin"], variable: "--font-hand", display: "swap" });

export const metadata: Metadata = { title: "Your jar" };

export default function JarPage() {
  if (!HOUSE_OPEN) notFound();
  return (
    <PageSlide>
      <main className={`relative h-[calc(100dvh-var(--tabs))] min-h-[400px] overflow-hidden ${hand.variable}`}>
        <Jar />
      </main>
    </PageSlide>
  );
}
