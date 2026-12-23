"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect } from "react";
import { startAccount } from "@/lib/account";
import { startCounting, wentTo } from "@/lib/count";
import { startNews } from "@/lib/news";
import { startPush } from "@/lib/push";
import { showTheme } from "@/lib/settings";

function Went() {
  const path = usePathname();
  useEffect(() => wentTo(path), [path]);
  return null;
}

/** What has to run once on every page: the account, notifications, and colors that follow the phone. */
export function Start() {
  useEffect(() => {
    startAccount();
    startPush();
    startNews();
    startCounting();
    showTheme();
    const dark = matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", showTheme);
    return () => dark.removeEventListener("change", showTheme);
  }, []);
  return (
    <Suspense fallback={null}>
      <Went />
    </Suspense>
  );
}
