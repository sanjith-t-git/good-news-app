import type { Metadata } from "next";
import { NewsList } from "@/components/news-list";
import { NotifyCard } from "@/components/notify";
import { PageHeader } from "@/components/page-header";
import { PageSlide } from "@/components/page-slide";

export const metadata: Metadata = { title: "Notifications" };

export default function Notifications() {
  return (
    <PageSlide>
      <PageHeader title="Notifications" line="What happened in the stories you follow." />
      <main className="flex flex-col gap-5 px-4 pt-3 pb-6 tablet:px-7 desk:max-w-[1240px] desk:px-9 wide:grid wide:grid-cols-2 wide:items-start wide:gap-6">
        <NotifyCard />
        <section aria-labelledby="updates" className="flex flex-col gap-3">
          <h2 id="updates" className="text-[19px]">
            Updates
          </h2>
          <NewsList />
        </section>
      </main>
    </PageSlide>
  );
}
