"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import { Icon } from "./icons";

const CLOSE_AFTER = 90; // pixels pulled down
const LEAVE_MS = 200;

/** Slide a panel away from where it is, and only then close it. The other way round, a phone that
 * can't keep a closed panel in front (an iPhone) loses it behind the page in the middle of the move. */
export function closeSheet(sheet: HTMLDialogElement | null) {
  if (!sheet?.open || sheet.dataset.leaving) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return sheet.close();
  const from = getComputedStyle(sheet).transform;
  sheet.dataset.leaving = "true";
  // On a big screen it stands in the middle, and only fades.
  const middle = getComputedStyle(sheet).marginBottom !== "0px";
  const slide = sheet.animate([{ transform: from }, middle ? { transform: "translateY(14px)", opacity: 0 } : { transform: "translateY(100%)" }], {
    duration: LEAVE_MS,
    easing: "cubic-bezier(0.3, 0.2, 0.6, 1)", // away at once, so that the tap is felt
    fill: "forwards",
  });
  slide.onfinish = () => {
    sheet.close();
    sheet.style.translate = "";
    delete sheet.dataset.leaving;
    slide.cancel();
  };
}

/** A panel that comes up from the bottom. It closes with its cross, a tap beside it, or a pull on
 * its top. */
export function Sheet({
  sheet,
  id,
  title,
  foot,
  children,
}: {
  sheet: RefObject<HTMLDialogElement | null>;
  id: string;
  title: string;
  /** Stays in view under the part that scrolls. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  const pull = useRef<number | null>(null);
  const close = () => closeSheet(sheet.current);
  return (
    <dialog
      ref={sheet}
      aria-labelledby={id}
      className="sheet"
      onCancel={(e) => {
        // The Escape key, or the back button on Android.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="flex max-h-[82dvh] flex-col">
        <div
          className="flex-none touch-none px-4 pt-2.5 pb-2"
          onPointerDown={(e) => {
            if ((e.target as Element).closest("button")) return;
            pull.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (pull.current === null) return;
            e.currentTarget.closest("dialog")!.style.translate = `0 ${Math.max(0, e.clientY - pull.current)}px`;
          }}
          onPointerUp={(e) => {
            if (pull.current === null) return;
            const far = e.clientY - pull.current > CLOSE_AFTER;
            pull.current = null;
            // It goes on from where the finger let go.
            if (far) close();
            if (!e.currentTarget.closest("dialog")!.dataset.leaving) e.currentTarget.closest("dialog")!.style.translate = "";
          }}
          onPointerCancel={(e) => {
            pull.current = null;
            e.currentTarget.closest("dialog")!.style.translate = "";
          }}
        >
          <span aria-hidden="true" className="mx-auto block h-[5px] w-11 rounded-full bg-line tablet:hidden" />
          <div className="flex items-center justify-between pt-1.5">
            <h2 id={id} className="text-[22px]">
              {title}
            </h2>
            <button type="button" aria-label="Close" onClick={close} className="flex size-11 items-center justify-center">
              <Icon name="close" weight={2.2} />
            </button>
          </div>
        </div>
        <div
          className={`flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain px-3 ${foot ? "pb-3" : "pb-[max(20px,env(safe-area-inset-bottom))]"}`}
        >
          {children}
        </div>
        {foot && (
          <div className="flex flex-none gap-2.5 border-t-[1.5px] border-line px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]">
            {foot}
          </div>
        )}
      </div>
    </dialog>
  );
}
