"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { dayName } from "@/lib/house";
import { ceiling, share, useNumbers, type Numbers } from "@/lib/numbers";
import { Notice } from "./story-bits";

const n = (v: number) => v.toLocaleString("en");
const people = (v: number) => `${n(v)} ${v === 1 ? "person" : "people"}`;

function Tile({ name, value, line }: { name: string; value: string; line?: string }) {
  return (
    <div className="card flex min-w-0 flex-col gap-0.5 p-3.5">
      <h2 className="text-[13px] leading-[1.3] font-medium text-muted">{name}</h2>
      <p className="text-[28px] leading-[1.1] font-bold">{value}</p>
      {line && <p className="text-[13px] leading-[1.35] text-muted">{line}</p>}
    </div>
  );
}

function Part({ title, line, children }: { title: string; line?: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[19px] leading-[1.25]">{title}</h2>
        {line && <p className="text-[13px] leading-[1.4] text-muted">{line}</p>}
      </div>
      {children}
    </section>
  );
}

const HIGH = 120;

/** A bar for each of the last 30 days. The day under the finger or mouse is told above them. */
function Days({ days }: Pick<Numbers, "days">) {
  const [at, setAt] = useState(days.length - 1);
  const top = ceiling(Math.max(...days.map((d) => d.all)));
  const d = days[at];
  return (
    <Part title="People each day" line="The last 30 days">
      <p role="status" className="text-[15px] leading-[1.4]">
        <b className="font-semibold">{dayName(d.day)}</b>: {people(d.all)}, {n(d.new)} for the first time
      </p>
      <div className="flex gap-2">
        <div className="relative flex-1 border-b-[1.5px] border-line" style={{ height: HIGH }} onPointerLeave={() => setAt(days.length - 1)}>
          <span aria-hidden="true" className="absolute inset-x-0 top-0 border-t border-line" />
          <span aria-hidden="true" className="absolute inset-x-0 top-1/2 border-t border-line" />
          <div className="absolute inset-0 flex items-end">
            {days.map((day, i) => (
              <button
                key={day.day}
                type="button"
                aria-label={`${dayName(day.day)}: ${people(day.all)}, ${n(day.new)} for the first time`}
                className="flex h-full flex-1 items-end px-px"
                onPointerEnter={() => setAt(i)}
                onFocus={() => setAt(i)}
                onClick={() => setAt(i)}
              >
                <span
                  className="block w-full rounded-t-[4px] bg-go"
                  style={{ height: (day.all / top) * HIGH, minHeight: day.all ? 2 : 0, opacity: i === at ? 1 : 0.62 }}
                />
              </button>
            ))}
          </div>
        </div>
        <div aria-hidden="true" className="relative w-7 text-[12px] leading-none text-muted" style={{ height: HIGH }}>
          <span className="absolute top-0 -translate-y-1/2">{n(top)}</span>
          <span className="absolute top-1/2 -translate-y-1/2">{n(top / 2)}</span>
          <span className="absolute bottom-0 translate-y-1/2">0</span>
        </div>
      </div>
      <p aria-hidden="true" className="flex justify-between pr-9 text-[12px] text-muted">
        <span>{dayName(days[0].day)}</span>
        <span>{dayName(days.at(-1)!.day)}</span>
      </p>
    </Part>
  );
}

function Rows({ rows, none }: { rows: [name: ReactNode, value: string][]; none: string }) {
  if (!rows.length) return <p className="text-[15px] leading-[1.45] text-muted">{none}</p>;
  return (
    <ul>
      {rows.map(([name, value], i) => (
        <li key={i} className="flex min-h-11 items-center justify-between gap-4 border-t-[1.5px] border-line py-2 text-[15px] leading-[1.35] first:border-t-0">
          <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
          <span className="flex-none font-semibold">{value}</span>
        </li>
      ))}
    </ul>
  );
}

const USES: [string, string][] = [
  ["story", "Opened a story"],
  ["reels", "Opened Reels"],
  ["following", "Opened Following"],
  ["house", "Opened the treehouse"],
  ["jar", "Opened the jar"],
  ["passport", "Opened the passport"],
  ["share", "Shared a story"],
  ["install", "Came from their home screen"],
  ["tour", "Saw the welcome tour to its end"],
  ["tour_skipped", "Skipped the welcome tour"],
];

export function NumbersView() {
  const [got, again] = useNumbers();
  if (got === "loading") {
    return (
      <div role="status" className="bone h-[230px] rounded-[14px]">
        <span className="sr-only">Loading the numbers</span>
      </div>
    );
  }
  if (got === "out" || got === "refused") {
    return (
      <Notice title="This page is for the people who run Goody">
        <Link href={got === "out" ? "/account" : "/"} className="btn btn-sun">
          {got === "out" ? "Sign in" : "Back to the stories"}
        </Link>
      </Notice>
    );
  }
  if (got === "failed") {
    return (
      <Notice title="We couldn't load the numbers">
        <button type="button" onClick={again} className="btn btn-sun">
          Try again
        </button>
      </Notice>
    );
  }
  const back = [
    ["The next day", got.returned.next_day],
    ["Within a week", got.returned.first_week],
    ["In their second week", got.returned.second_week],
  ] as const;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 wide:col-span-2 wide:grid-cols-4 wide:gap-6">
        <Tile name="Today" value={n(got.days.at(-1)!.all)} line={`${n(got.days.at(-1)!.new)} for the first time`} />
        <Tile name="Last 7 days" value={n(got.week)} line={`${n(got.week_before)} in the 7 before`} />
        <Tile name="Last 30 days" value={n(got.month)} line={`${n(got.ever)} since counting began`} />
        <Tile name="Accounts" value={n(got.accounts)} line={`${n(got.notified)} ${got.notified === 1 ? "phone gets" : "phones get"} notifications`} />
      </div>
      <Days days={got.days} />
      <Part title="People who came back" line="Of those whose first visit was long enough ago">
        <Rows none="" rows={back.map(([name, b]) => [name, share(b) ? `${share(b)} (${n(Math.min(b.came, b.of))} of ${n(b.of)})` : "Too early to say"])} />
      </Part>
      <Part title="Most followed stories" line="With and without an account">
        <Rows
          none="Nobody follows a story yet."
          rows={got.stories.map((s) => [
            <Link key={s.id} href={`/story/${s.id}`} className="underline-offset-2 hover:underline">
              {s.title}
            </Link>,
            n(s.followers),
          ])}
        />
      </Part>
      <Part title="Where new people came from" line="The last 30 days. Add ?from=reddit to a link you post to see it here.">
        <Rows
          none="No first visits yet."
          rows={got.sources.map((s) => [s.source === "direct" ? "Typed it in, or from an app that doesn't say" : s.source, n(s.visits)])}
        />
      </Part>
      <Part title="What they used" line="The last 7 days. Each person counts once a day.">
        <Rows none="Nothing yet." rows={USES.filter(([key]) => got.uses[key]).map(([key, name]) => [name, n(got.uses[key])])} />
      </Part>
      <p className="px-1 text-[13px] leading-[1.45] text-muted">
        One browser counts as one person. Your own devices are left out once they have opened this page.
      </p>
    </>
  );
}
