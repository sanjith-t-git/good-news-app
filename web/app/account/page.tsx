import type { Metadata } from "next";
import { AccountView } from "@/components/account-view";
import { PageHeader } from "@/components/page-header";
import { PageSlide } from "@/components/page-slide";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <PageSlide>
      <PageHeader title="Account" line="Your stories and settings." />
      <main className="flex flex-col gap-4 px-4 pt-3 pb-6 tablet:px-7 desk:max-w-[1240px] desk:px-9 wide:grid wide:grid-cols-2 wide:grid-rows-[auto_1fr] wide:items-start wide:gap-6">
        <AccountView />
      </main>
    </PageSlide>
  );
}
