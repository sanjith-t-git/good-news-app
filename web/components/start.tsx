"use client";

import { useEffect } from "react";
import { startAccount } from "@/lib/account";
import { startPush } from "@/lib/push";
import { showTheme } from "@/lib/settings";

/** What has to run once on every page: the account, notifications, and colors that follow the phone. */
export function Start() {
  useEffect(() => {
    startAccount();
    startPush();
    showTheme();
    const dark = matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", showTheme);
    return () => dark.removeEventListener("change", showTheme);
  }, []);
  return null;
}
