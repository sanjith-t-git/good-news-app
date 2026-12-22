"use client";

import { useEffect, useState } from "react";
import { callOpen, reader, useAccount } from "./account";
import { leaveOut } from "./count";

type Back = { of: number; came: number };
/** What site_numbers() in the database answers. */
export type Numbers = {
  today: string;
  days: { day: string; all: number; new: number }[];
  week: number;
  week_before: number;
  month: number;
  ever: number;
  returned: { next_day: Back; first_week: Back; second_week: Back };
  sources: { source: string; visits: number }[];
  uses: Record<string, number>;
  stories: { id: number; title: string; status: string; followers: number; accounts: number }[];
  accounts: number;
  notified: number;
};
export type Shown = Numbers | "loading" | "out" | "refused" | "failed";

/** Whoever may see the numbers runs Goody, so from then on their own visits are left out. */
export function useNumbers(): [Shown, () => void] {
  const { state } = useAccount();
  const [got, setGot] = useState<Exclude<Shown, "out">>("loading");
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (state !== "in" || !reader()) return;
    let gone = false;
    callOpen<Numbers>("site_numbers").then(
      (numbers) => {
        if (gone) return;
        leaveOut();
        setGot(numbers);
      },
      (e: Error) => !gone && setGot(/^(401|403|404)$/.test(e.message) ? "refused" : "failed"),
    );
    return () => {
      gone = true;
    };
  }, [state, turn]);
  return [state === "out" ? "out" : got, () => setTurn(turn + 1)];
}

/** "40%", or null while nobody could have come back yet. */
export const share = ({ of, came }: Back) => (of ? `${Math.round((Math.min(came, of) / of) * 100)}%` : null);
/** The top of the scale: a round number that the highest bar fits under. */
export function ceiling(most: number) {
  if (most <= 4) return 4;
  const ten = 10 ** Math.floor(Math.log10(most));
  return [1, 2, 4, 5, 10].map((n) => n * ten).find((n) => n >= most)!;
}
