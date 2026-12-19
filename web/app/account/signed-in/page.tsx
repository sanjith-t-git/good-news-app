import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { FinishSignIn } from "@/components/signed-in";

export const metadata: Metadata = { title: "Signing in", robots: { index: false }, referrer: "no-referrer" };

export default function SignedInPage() {
  return (
    <>
      <PageHeader title="Account" line="Your stories and settings." />
      <main className="flex flex-col gap-4 px-4 pt-3 pb-6">
        <FinishSignIn />
      </main>
    </>
  );
}
