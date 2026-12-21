import type { Metadata } from "next";
import { PageSlide } from "@/components/page-slide";
import { Book } from "@/components/passport/book";
import { Treeline } from "@/components/treeline";

export const metadata: Metadata = { title: "Passport" };

export default function PassportPage() {
  return (
    <PageSlide>
      <main className="relative h-[calc(100dvh-var(--tabs))] min-h-[440px] overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[250px] overflow-hidden bg-head">
          <Treeline />
        </div>
        <div className="relative h-full">
          <Book />
        </div>
      </main>
    </PageSlide>
  );
}
