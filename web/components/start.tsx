"use client";

import { useEffect } from "react";
import { startAccount } from "@/lib/account";
import { showTheme } from "@/lib/settings";

/** What has to run once on every page: the account, and colors that follow the phone. */
export function Start() {
  useEffect(() => {
    startAccount();
    showTheme();
    const dark = matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", showTheme);
    return () => dark.removeEventListener("change", showTheme);
  }, []);
  return null;
}
