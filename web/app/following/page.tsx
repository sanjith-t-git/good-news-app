import type { Metadata } from "next";
import { FollowingList } from "@/components/following-list";
import { PageHeader } from "@/components/page-header";
import { PageSlide } from "@/components/page-slide";

export const metadata: Metadata = { title: "Following" };

export default function Following() {
  return (
    <PageSlide>
      <PageHeader title="Following" line="Your stories, and where they stand." />
      <main className="flex flex-col gap-4 px-4 pt-3 pb-6">
        <FollowingList />
      </main>
    </PageSlide>
  );
}
