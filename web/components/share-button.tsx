"use client";

import { useState } from "react";
import { used } from "@/lib/count";
import { Icon } from "./icons";

export function ShareButton({ title, path }: { title: string; path?: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    used("share");
    const url = path ? new URL(path, window.location.href).href : window.location.href;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // The reader closed the share sheet.
    }
  };
  return (
    <div className="flex items-center gap-2">
      <span role="status" className={copied ? "rounded-full bg-card px-3 py-1.5 text-sm font-semibold" : "sr-only"}>
        {copied ? "Link copied" : ""}
      </span>
      <button type="button" onClick={share} aria-label="Share this story" className="round">
        <Icon name="share" weight={2.2} />
      </button>
    </div>
  );
}
