"use client";

import { HomeLogo } from "@/components/home-logo";
import { Notice } from "@/components/story-bits";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="px-4 py-10">
      <HomeLogo />
      <h1 className="pt-5 pb-4 text-[30px] leading-[1.14]">We couldn&apos;t load the stories</h1>
      <Notice title="This is usually short">
        <p className="text-sm leading-[1.45]">Check your connection, then try again.</p>
        <button type="button" onClick={() => retry()} className="btn btn-sun">
          Try again
        </button>
      </Notice>
    </main>
  );
}
