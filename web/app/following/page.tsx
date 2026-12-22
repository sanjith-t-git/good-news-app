import type { Metadata } from "next";
import { FollowingList } from "@/components/following-list";
import { PageHeader } from "@/components/page-header";
import { PageSlide } from "@/components/page-slide";

export const metadata: Metadata = { title: "Following" };

export default function Following() {
  return (
    <PageSlide>
      <PageHeader title="Following" line="Your stories, and where they stand." />
      <main className="feed feed-page pt-3 tablet:min-h-[50dvh] tablet:content-start">
        <FollowingList />
      </main>
    </PageSlide>
  );
}
