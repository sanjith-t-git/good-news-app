import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { House } from "@/components/house/house";
import { PageSlide } from "@/components/page-slide";
import { SAMPLE, SAMPLE_TODAY } from "@/lib/house-sample";
import { HOUSE_OPEN } from "@/lib/house-open";

export const metadata: Metadata = { title: "House" };

export default function HousePage() {
  if (!HOUSE_OPEN) notFound();
  return (
    <PageSlide>
      <main className="relative h-[calc(100dvh-var(--tabs))] overflow-hidden">
        <Suspense fallback={<div className="house" />}>
          <House things={SAMPLE} today={SAMPLE_TODAY} />
        </Suspense>
      </main>
    </PageSlide>
  );
}
