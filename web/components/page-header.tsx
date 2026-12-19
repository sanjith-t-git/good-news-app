import { Treeline } from "./treeline";

function Logo() {
  return (
    <div className="flex items-center gap-[9px]">
      <span className="flex size-9 items-center justify-center rounded-[10px] bg-sun text-on-sun">
        <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true" stroke="currentColor" strokeWidth="2">
          <path d="M16 6Q16 3 19.5 2" fill="none" strokeLinecap="round" />
          <path d="M8 14Q8 27 16 29.5 24 27 24 14Z" fill="#d08a4e" strokeLinejoin="round" />
          <path d="M4.5 14.5Q5 6 16 6 27 6 27.5 14.5Z" fill="#8a5a3a" strokeLinejoin="round" />
        </svg>
      </span>
      <p className="text-[22px] font-bold tracking-[-0.01em]">Goody</p>
    </div>
  );
}

export function PageHeader({
  title,
  line,
  tall = false,
}: {
  title: string;
  line: string;
  /** Leaves room for a row of buttons over the trees. */
  tall?: boolean;
}) {
  return (
    <header
      className={`relative overflow-hidden bg-head px-4 pt-[18px] text-head-ink ${tall ? "pb-[170px]" : "pb-[142px]"}`}
    >
      <Treeline />
      <div className="relative flex flex-col gap-3.5">
        <Logo />
        <div className="flex flex-col gap-1">
          <h1 className="text-[34px] leading-[1.1]">{title}</h1>
          <p className="text-[15px] leading-[1.4] text-head-muted">{line}</p>
        </div>
      </div>
    </header>
  );
}
