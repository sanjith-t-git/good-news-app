import type { ReactNode } from "react";
import { HomeLogo } from "./home-logo";
import { Treeline } from "./treeline";

export function PageHeader({
  title,
  line,
  tall = false,
  aside,
}: {
  title: string;
  line: string;
  /** Leaves room for a row of buttons over the trees. */
  tall?: boolean;
  /** Sits across from the logo. */
  aside?: ReactNode;
}) {
  return (
    <header
      className={`relative overflow-hidden bg-head px-4 pt-[13px] text-head-ink ${tall ? "pb-[170px]" : "pb-[142px]"}`}
    >
      <Treeline />
      <div className="relative flex flex-col gap-[9px]">
        <div className="flex min-h-[46px] items-center justify-between">
          <HomeLogo />
          {aside}
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="text-[34px] leading-[1.1]">{title}</h1>
          <p className="text-[15px] leading-[1.4] text-head-muted">{line}</p>
        </div>
      </div>
    </header>
  );
}
