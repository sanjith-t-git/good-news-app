"use client";

import { setCounting, useCounting } from "@/lib/count";

/** Lets a reader say whether their visits may be counted. */
export function CountSwitch() {
  const counting = useCounting();
  if (counting === "asked") {
    return (
      <p role="status" className="card p-4">
        Your browser asks sites not to track you, so your visits aren&apos;t counted.
      </p>
    );
  }
  const on = counting === "on";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-describedby="count-line"
      disabled={counting === null}
      onClick={() => setCounting(!on)}
      className="card flex min-h-[68px] w-full items-center gap-3 px-4 py-2.5 text-left"
    >
      <span className="flex flex-1 flex-col gap-0.5">
        Count my visits
        <span id="count-line" className="text-[13px] leading-[1.4] text-muted">
          {on ? "On. It only adds one to a total." : "Off. This browser is left out of the totals."}
        </span>
      </span>
      <span className={`toggle ${on ? "bg-go" : "bg-line"}`}>
        <span style={{ transform: on ? "translateX(20px)" : undefined }} />
      </span>
    </button>
  );
}
