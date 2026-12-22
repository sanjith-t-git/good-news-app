import type { Metadata } from "next";
import { NumbersView } from "@/components/numbers";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Numbers", robots: { index: false } };

/** For the people who run Goody. The database gives the numbers to nobody else. */
export default function Numbers() {
  return (
    <>
      <PageHeader title="Numbers" line="How many people come, and come back." />
      <main className="flex flex-col gap-4 px-4 pt-4 pb-8 tablet:px-7 desk:max-w-[1240px] desk:px-9 wide:grid wide:grid-cols-2 wide:items-start wide:gap-6">
        <NumbersView />
      </main>
    </>
  );
}
