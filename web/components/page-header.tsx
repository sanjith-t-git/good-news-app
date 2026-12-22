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
      className={`page-head relative overflow-hidden bg-head px-4 pt-[13px] text-head-ink tablet:px-7 tablet:pt-7 desk:px-9 ${tall ? "pb-[170px] tablet:pb-[140px]" : "pb-[142px] tablet:pb-[118px]"}`}
    >
      <Treeline />
      <div className="page-head-in relative flex flex-col gap-[9px]">
        <div className="page-head-top flex min-h-[46px] items-center justify-between tablet:absolute tablet:top-0 tablet:right-0">
          <div className="tablet:hidden">
            <HomeLogo />
          </div>
          {aside}
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="text-[34px] leading-[1.1] tablet:text-[40px]">{title}</h1>
          <p className="page-line text-[15px] leading-[1.4] text-head-muted tablet:text-base">{line}</p>
        </div>
      </div>
    </header>
  );
}
