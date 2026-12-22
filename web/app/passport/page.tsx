import type { Metadata } from "next";
import { PageSlide } from "@/components/page-slide";
import { Book } from "@/components/passport/book";
import { Treeline } from "@/components/treeline";
import { WideForest } from "@/components/wide-forest";

export const metadata: Metadata = { title: "Passport" };

export default function PassportPage() {
  return (
    <PageSlide>
      <main className="relative h-[calc(100dvh-var(--tabs))] min-h-[440px] overflow-hidden wide:bg-head">
        <div className="absolute inset-x-0 top-0 h-[250px] overflow-hidden bg-head wide:hidden">
          <Treeline />
        </div>
        <WideForest id="passport-trees" className="passport-forest hidden wide:block" />
        <div className="relative h-full">
          <Book />
        </div>
      </main>
    </PageSlide>
  );
}
