"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type RefObject } from "react";
import { answered, askInstall, mayInvite, useInstall, type Install } from "@/lib/install";
import { usePushOffer } from "@/lib/push";
import { useArrival } from "@/lib/stamps";
import { Acorn } from "./acorn";
import { Icon } from "./icons";
import { closeSheet, Sheet } from "./sheet";

const AFTER_MS = 4000; // a look around first
const BYE_MS = 6000;

/** `name` tells several of these on one page apart. */
export function Steps({ sheet, how, name = "install" }: { sheet: RefObject<HTMLDialogElement | null>; how: Install; name?: string }) {
  const steps =
    how === "ios"
      ? ["Tap the Share button in your browser, the square with an arrow pointing up.", "Scroll down and tap Add to Home Screen.", "Tap Add. Goody is now with your other apps."]
      : ["Open your browser's menu, usually three dots or lines.", "Tap Add to Home screen or Install app.", "Goody is now with your other apps."];
  return (
    <Sheet
      sheet={sheet}
      id={`${name}-steps-${how}`}
      title="Add Goody to your phone"
      foot={
        <button type="button" onClick={() => closeSheet(sheet.current)} className="btn btn-sun flex-1">
          Got it
        </button>
      }
    >
      <ol className="flex flex-col gap-3 px-1 pt-1 pb-3">
        {steps.map((s, i) => (
          <li key={s} className="flex items-start gap-3 text-[15px] leading-[1.45]">
            <span className="flex size-7 flex-none items-center justify-center rounded-full bg-soft text-sm font-semibold">
              {i + 1}
            </span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}

/** Asks on the first couple of visits. After a no it never asks again by itself. */
function Invite() {
  const how = useInstall();
  const offering = usePushOffer();
  const other = !!useArrival() || offering; // one thing at a time
  const path = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<"waiting" | "asking" | "bye" | "gone">("waiting");

  // A browser without a question of its own is only worth a word on iPhones.
  const can = how === "ask" || how === "ios";
  useEffect(() => {
    if (state !== "waiting" || !can || !mayInvite()) return;
    const timer = setTimeout(() => setState("asking"), AFTER_MS);
    return () => clearTimeout(timer);
  }, [state, can]);
  useEffect(() => {
    if (state !== "bye") return;
    const timer = setTimeout(() => setState("gone"), BYE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const no = () => {
    answered("no");
    setState("bye");
  };
  const yes = async () => {
    if (how === "ios") {
      answered("yes");
      setState("gone");
      sheet.current?.showModal();
    } else if (await askInstall()) {
      answered("yes");
      setState("gone");
    } else no();
  };
  const quiet = path === "/account" || path === "/account/signed-in" || path === "/privacy";

  return (
    <>
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabs)+12px)] z-[8] mx-auto max-w-[480px] px-4">
        {state === "asking" && !quiet && !other && (
          <div className="undo pointer-events-auto flex flex-col gap-3 rounded-[14px] border-[1.5px] border-[#8fa598] bg-head p-3.5 text-head-ink">
            <div className="flex items-center gap-3">
              <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-sun text-on-sun">
                <Acorn size={30} />
              </span>
              <p className="text-[15px] leading-[1.4]">
                <b className="block font-semibold">Keep Goody on your phone?</b>
                <span className="text-head-muted">It opens like an app, from your home screen.</span>
              </p>
            </div>
            <div className="flex gap-2.5">
              <button type="button" onClick={no} className="btn flex-1" style={{ border: "var(--chip-border)" }}>
                No thanks
              </button>
              <button type="button" onClick={() => void yes()} className="btn btn-sun flex-1">
                Add Goody
              </button>
            </div>
          </div>
        )}
        {state === "bye" && (
          <p className="undo rounded-[14px] border-[1.5px] border-[#8fa598] bg-head px-4 py-3.5 text-[15px] leading-[1.4] text-head-ink">
            No problem. You can add it any time in your account settings.
          </p>
        )}
      </div>
      <Steps sheet={sheet} how="ios" />
    </>
  );
}

export function InstallInvite() {
  return (
    <Suspense fallback={null}>
      <Invite />
    </Suspense>
  );
}

/** The same in the settings, always there until Goody is on the phone. */
export function InstallRow() {
  const how = useInstall();
  const sheet = useRef<HTMLDialogElement>(null);
  if (how === "installed") {
    return (
      <p className="flex min-h-[56px] items-center gap-3 text-[15px]">
        <Icon name="phone" size={22} />
        <span className="flex-1">Goody is on this device</span>
        <Icon name="check" size={20} weight={2.4} />
      </p>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (how === "ask") void askInstall().then((ok) => ok && answered("yes"));
          else sheet.current?.showModal();
        }}
        className="flex min-h-[56px] w-full items-center gap-3 text-left text-[15px]"
      >
        <Icon name="phone" size={22} />
        <span className="flex-1">Add Goody to your phone</span>
        <span className="-rotate-90">
          <Icon name="down" size={20} />
        </span>
      </button>
      <Steps sheet={sheet} how={how === "ios" ? "ios" : "menu"} />
    </>
  );
}
