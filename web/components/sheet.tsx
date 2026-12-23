"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";

const CLOSE_AFTER = 90; // pixels pulled down
const LEAVE_MS = 200;

// What ends the move of a panel that is on its way out.
const leaving = new WeakMap<HTMLDialogElement, () => void>();

/** Opens a light panel. One that is still on its way out is closed first, so it can come back at once. */
export function openLight(sheet: HTMLDialogElement | null) {
  if (!sheet) return;
  leaving.get(sheet)?.();
  if (!sheet.open) sheet.show();
}

/** Slide a panel away from where it is, and only then close it. The other way round, a phone that
 * can't keep a closed panel in front (an iPhone) loses it behind the page in the middle of the move. */
export function closeSheet(sheet: HTMLDialogElement | null) {
  if (!sheet?.open || sheet.dataset.leaving) return;
  sheet.dispatchEvent(new Event("leaving"));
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
  const done = () => {
    leaving.delete(sheet);
    sheet.close();
    sheet.style.translate = "";
    delete sheet.dataset.leaving;
    slide.onfinish = null;
    slide.cancel();
  };
  slide.onfinish = done;
  leaving.set(sheet, done);
}

/** A panel that comes up from the bottom. It closes with its cross, a tap beside it, or a pull on
 * its top. */
export function Sheet({
  sheet,
  id,
  title,
  foot,
  light = false,
  onClosed,
  children,
}: {
  sheet: RefObject<HTMLDialogElement | null>;
  id: string;
  title: string;
  /** Stays in view under the part that scrolls. */
  foot?: ReactNode;
  /** For a page with a very big drawing. A modal panel makes the browser look at every part of the page
   * again as it opens and closes, which froze the treehouse for a moment. This one is an ordinary panel
   * on top of everything, which keeps the keyboard inside by itself. Open it with openLight. */
  light?: boolean;
  onClosed?: () => void;
  children: ReactNode;
}) {
  const pull = useRef<number | null>(null);
  const close = () => closeSheet(sheet.current);
  useEffect(() => {
    const panel = sheet.current;
    if (!light || !panel) return;
    const key = (e: KeyboardEvent) => {
      if (!panel.open) return;
      if (e.key === "Escape") return closeSheet(panel);
      if (e.key !== "Tab") return;
      const all = [...panel.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")];
      const at = all.indexOf(document.activeElement as HTMLElement);
      if (at > 0 && at < all.length - 1) return;
      const next = e.shiftKey ? (at > 0 ? at - 1 : all.length - 1) : (at + 1) % all.length;
      e.preventDefault();
      all[next]?.focus();
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      leaving.get(panel)?.();
      if (panel.open) panel.close();
    };
  }, [light, sheet]);
  const panel = (
    <dialog
      ref={sheet}
      aria-modal={light || undefined}
      data-light={light || undefined}
      onClose={onClosed}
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
  if (!light) return panel;
  return createPortal(
    <>
      {panel}
      <div aria-hidden="true" className="sheet-scrim" onClick={close} />
    </>,
    document.body,
  );
}
