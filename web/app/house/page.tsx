import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReaderHouse } from "@/components/house/reader-house";
import { PageSlide } from "@/components/page-slide";
import { HOUSE_OPEN } from "@/lib/house-open";

export const metadata: Metadata = { title: "House" };

export default function HousePage() {
  if (!HOUSE_OPEN) notFound();
  return (
    <PageSlide>
      <main className="relative h-[calc(100dvh-var(--tabs))] overflow-hidden">
        <Suspense fallback={<div className="house" />}>
          <ReaderHouse />
        </Suspense>
      </main>
    </PageSlide>
  );
}
