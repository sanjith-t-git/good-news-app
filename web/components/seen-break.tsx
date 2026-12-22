/** Sits between the stories the reader has not seen and the ones they have. */
export function SeenBreak({ all, filtered }: { all: boolean; filtered: boolean }) {
  return (
    <div className="feed-whole flex flex-col items-center gap-1.5 rounded-[14px] bg-soft px-5 py-5 text-center">
      <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="var(--go)" />
        <path d="M7 12.5l3.4 3.4L17 9" fill="none" stroke="var(--bg)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h2 className="text-[19px] leading-[1.25]">
        {filtered ? "You've seen every story here" : "You've seen all the stories for today"}
      </h2>
      <p className="text-sm leading-[1.45] text-muted">
        {all ? "New ones arrive through the day. " : ""}Below are older stories you&apos;ve already seen.
      </p>
    </div>
  );
}
