"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { lookOf } from "@/lib/envelopes";
import { longDay, type Moment } from "@/lib/moments";
import { play } from "@/lib/sound";
import { ENVELOPE, FlapOpen, FlapShut, Front, Inside, Pocket } from "./envelope";
import { calm, type Spot } from "./pile";

// A letter that has been taken out of the jar. It flies up as an envelope, opens, and its page comes
// out and close. Without any of the movement below, the page is simply there.

/** The place it all happens in, which is fitted to the screen. */
const STAGE = { width: 390, height: 596 };
const TAP_MS = 600;
const LONGEST_MS = 1800;
const FADE_MS = 220;
/** The middle of the envelope once it has arrived. */
const HERE = { x: 195, y: 441 };

// The page on its way: in the pocket, just clear of it, above it, and close up.
const IN_POCKET = { transform: "translateY(274px) scale(0.7)" };
const CLEAR = { transform: "translateY(25px) scale(0.7)" };
const ABOVE = { transform: "translateY(-108px) scale(0.7)" };
const CLOSE = { transform: "none" };
/** The page is taller than the pocket. This edge stands still just inside the bottom of the envelope and
 * hides what is below it. It comes and goes while the whole page is above it, so nobody sees that. */
const POCKET_EDGE = { clipPath: "inset(-400px -100px 76px)" };

// The envelope's whole way is always one animation. When a later one of its movements was an animation of its
// own, Safari hid the envelope until that one began.
/** Where the envelope rests, and where it sinks to when it is empty. */
const WHOLE = { opacity: 1, transform: "translate(0px, 0px) scale(1, 1) rotate(0rad)" };
const HALFWAY = { opacity: 1, transform: "translate(0px, 150px) scale(1, 1) rotate(0rad)" };
const SUNK = { opacity: 0, transform: "translate(0px, 330px) scale(1, 1) rotate(0rad)" };
/** The two halves of "ease-in-out", for a movement that passes through a place on its way. */
const SETTING_OFF = "cubic-bezier(0.42, 0, 0.71, 0.5)";
const ARRIVING = "cubic-bezier(0.29, 0.5, 0.58, 1)";
/** The same for "ease-in", at HALFWAY. */
const SINKING = "cubic-bezier(0.32, 0, 0.72, 0.54)";
const SINKING_ON = "cubic-bezier(0.59, 0.53, 1, 1)";
type Step = Keyframe & { at: number };

const Picture = ({ children, height = ENVELOPE.height }: { children: ReactNode; height?: number }) => (
  <svg viewBox={`0 0 ${ENVELOPE.width} ${height}`} className="absolute inset-0 overflow-visible" width={ENVELOPE.width} height={height}>
    {children}
  </svg>
);

export function Letter({
  moment,
  from,
  neck,
  onLeaving,
  onGone,
  onChange,
  onRemove,
}: {
  moment: Moment;
  from: Spot;
  /** Where the jar's opening is. */
  neck: () => Spot;
  /** The letter is on its way back into the jar. */
  onLeaving: () => void;
  onGone: () => void;
  onChange: () => void;
  /** Removes it for good. False if that could not be saved. */
  onRemove: () => boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const state = useRef<"open" | "leaving" | "gone">("open");
  const since = useRef(0);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const look = lookOf(moment.look);

  /** Moves every drawing that has this name. Both halves of the envelope share one. */
  const go = (name: string, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    const all = [...dialog.current!.querySelectorAll(`[data-part="${name}"]`)];
    return all.map((e) => e.animate(frames, { fill: "backwards", easing: "ease-in-out", ...options })).at(-1);
  };
  /** The same, as one animation whose steps say when they are, in milliseconds. */
  const route = (name: string, steps: Step[], fill: FillMode) => {
    const duration = steps.at(-1)!.at;
    return go(name, steps.map(({ at, ...step }) => ({ ...step, offset: at / duration })), { duration, fill, easing: "linear" });
  };
  const still = () => dialog.current?.getAnimations({ subtree: true }).forEach((a) => a.cancel());

  /** A place on the screen, as a move of the envelope from where it rests on the stage. */
  const placed = (spot: Spot) => {
    const box = stage.current!.getBoundingClientRect();
    const fit = box.width / STAGE.width;
    const x = (spot.x - box.left) / fit - HERE.x;
    const y = (spot.y - box.top) / fit - HERE.y;
    const size = spot.width / fit / ENVELOPE.width;
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(4)}, ${size.toFixed(4)}) rotate(${spot.angle.toFixed(3)}rad)`;
  };

  useLayoutEffect(() => {
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = area.current!;
      stage.current!.style.setProperty("--fit", String(Math.min(w / STAGE.width, h / STAGE.height)));
    };
    if (!dialog.current!.open) dialog.current!.showModal();
    fit();
    const resized = new ResizeObserver(fit);
    resized.observe(area.current!);
    return () => resized.disconnect();
  }, []);

  useLayoutEffect(() => {
    state.current = "open";
    since.current = performance.now();
    if (calm()) return;
    const start = placed(from);
    // Empty, it sinks away, and stays away.
    const sinks: Step[] = [
      { at: 660, ...WHOLE },
      { at: 1500, ...WHOLE, easing: SINKING },
      { at: 1852, ...HALFWAY, easing: SINKING_ON },
      { at: 1980, ...SUNK },
    ];
    go("shade", [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 220 });
    if (look.stamp) {
      // It shows its address in the jar, so it turns over on the way up.
      const edge = "translate(0px, -230px) scale(0, 0.36) rotate(0.05rad)";
      go("face", [{ opacity: 1, transform: start }, { opacity: 1, transform: edge }], { duration: 330, fill: "none", easing: "ease-in" });
      route("envelope", [
        { at: 0, opacity: 0, transform: edge },
        { at: 329, opacity: 0, transform: edge },
        { at: 330, opacity: 1, transform: edge, easing: "ease-out" },
        ...sinks,
      ], "both");
    } else {
      route("envelope", [
        { at: 0, opacity: 1, transform: start, easing: SETTING_OFF },
        { at: 330, opacity: 1, transform: "translate(0px, -230px) scale(0.34, 0.34) rotate(0.05rad)", easing: ARRIVING },
        ...sinks,
      ], "both");
    }
    // Both flaps rest where they are now, shut. Resting in their last place, they showed there for a
    // blink before they began to move.
    go("shut", [{ transform: "rotateX(0deg)" }, { transform: "rotateX(90deg)" }], { fill: "both", duration: 190, delay: 720, easing: "ease-in" });
    go("open", [{ transform: "rotateX(90deg)" }, { transform: "rotateX(180deg)" }], { fill: "both", duration: 210, delay: 910, easing: "ease-out" });
    go("page", [{ opacity: 0 }, { opacity: 0 }], { duration: 740 });
    go("page", [
      { ...IN_POCKET, easing: "ease-in" },
      { ...CLEAR, offset: 0.4, easing: "ease-out" },
      { ...ABOVE, offset: 0.64, easing: "ease-in-out" },
      CLOSE,
    ], { duration: 1020, delay: 1060, easing: "linear" });
    go("slot", [POCKET_EDGE, POCKET_EDGE], { duration: 1600 });
    go("foot", [{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 1900 });
    return still;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it opens once
  }, []);

  useEffect(() => void play("letterOut"), []);

  const gone = () => {
    if (state.current === "gone") return;
    state.current = "gone";
    if (dialog.current?.open) dialog.current.close();
    onGone();
  };

  const putBack = () => {
    if (state.current !== "open") return;
    state.current = "leaving";
    play("letterIn");
    onLeaving();
    if (calm()) return gone();
    still();
    const both = { fill: "both" } as const;
    const end = placed(neck());
    go("foot", [{ opacity: 1 }, { opacity: 0 }], { ...both, duration: 120 });
    go("page", [
      { ...CLOSE, easing: "ease-in-out" },
      { ...ABOVE, offset: 0.4, easing: "ease-in" },
      { ...CLEAR, offset: 0.66, easing: "ease-out" },
      IN_POCKET,
    ], { ...both, duration: 640, easing: "linear" });
    go("slot", [POCKET_EDGE, POCKET_EDGE], { fill: "forwards", duration: 1, delay: 300 });
    go("open", [{ transform: "rotateX(180deg)" }, { transform: "rotateX(90deg)" }], { ...both, duration: 110, delay: 630, easing: "ease-in" });
    go("shut", [{ transform: "rotateX(90deg)" }, { transform: "rotateX(0deg)" }], { ...both, duration: 130, delay: 740, easing: "ease-out" });
    go("page", [{ opacity: 1 }, { opacity: 0 }], { fill: "forwards", duration: 1, delay: 870 });
    go("shade", [{ opacity: 1 }, { opacity: 0 }], { ...both, duration: 300, delay: 880 });
    const comes: Step[] = [
      { at: 0, ...SUNK },
      { at: 40, ...SUNK, easing: "ease-out" },
      { at: 300, ...WHOLE },
    ];
    let last: Animation | undefined;
    if (look.stamp) {
      const edge = { opacity: 1, transform: "translate(0px, -60px) scale(0, 0.5) rotate(-0.05rad)" };
      route("envelope", [...comes, { at: 880, ...WHOLE, easing: "ease-in" }, { at: 1070, ...edge }], "both");
      last = go("face", [edge, { opacity: 1, transform: end }], { fill: "forwards", duration: 170, delay: 1070, easing: "ease-out" });
    } else {
      last = route("envelope", [...comes, { at: 880, ...WHOLE, easing: "ease-in-out" }, { at: 1220, opacity: 1, transform: end }], "both");
    }
    if (last) last.onfinish = gone;
    setTimeout(gone, LONGEST_MS); // a browser that is too busy to finish it doesn't keep the letter open
  };

  const ask = (on: boolean) => {
    play("tick");
    setFailed(false);
    setAsking(on);
  };

  /** It fades away, and is only gone once that is saved. */
  const remove = () => {
    if (state.current !== "open") return;
    state.current = "leaving";
    const done = () => {
      if (onRemove()) return;
      still();
      state.current = "open";
      setAsking(false);
      setFailed(true);
    };
    if (calm()) return done();
    still();
    for (const part of ["page", "shade", "foot"]) go(part, [{ opacity: 1 }, { opacity: 0 }], { fill: "both", duration: FADE_MS });
    setTimeout(done, FADE_MS);
  };

  /** A tap beside the page. The tap that took the letter out ends as a click here, on some phones. */
  const beside = () => {
    if (performance.now() - since.current > TAP_MS) putBack();
  };

  return (
    <dialog
      ref={dialog}
      aria-label="A good moment"
      aria-describedby="letter-text"
      className="letter"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (asking) ask(false);
        else putBack();
      }}
      onClose={(e) => {
        if (e.target === e.currentTarget) gone();
      }}
    >
      <div data-part="shade" className="absolute inset-0 bg-[rgb(12_24_17/0.62)]" onClick={beside} />
      <div ref={area} className="pointer-events-none relative min-h-0 flex-1">
        <div ref={stage} className="letter-stage">
          <div data-part="envelope" aria-hidden="true" className="letter-envelope">
            <div className="absolute inset-0 rounded-[10px] shadow-[0_14px_26px_rgb(12_24_17/0.42)]" />
            <Picture>
              <Inside look={look} />
            </Picture>
            <div data-part="open" className="letter-flap" style={{ transform: "rotateX(90deg)" }}>
              <Picture height={ENVELOPE.flap}>
                <FlapOpen look={look} line={2.5} />
              </Picture>
            </div>
          </div>
          <div data-part="slot" className="absolute inset-0">
            <article data-part="page" className="letter-page">
              <div className="letter-photo">
                {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
                <img src={`/art/${moment.picture}.svg`} alt="" width={236} height={190} className="h-[190px] w-[236px] object-cover" />
                <span aria-hidden="true" className="letter-tape" />
              </div>
              <div id="letter-text" className="contents">
                <p className="letter-text">{moment.text}</p>
                {moment.more && <p className="letter-more">{moment.more}</p>}
                <p className="mt-auto flex items-center gap-2 text-[14px] font-medium">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px] flex-none">
                    <path d="M12 20.5C5 15.5 3 12 3 8.8A4.8 4.8 0 0 1 12 6.6 4.8 4.8 0 0 1 21 8.8C21 12 19 15.5 12 20.5z" fill="#a93f2c" />
                  </svg>
                  <time dateTime={moment.day}>{longDay(moment.day)}</time>
                </p>
              </div>
            </article>
          </div>
          <div data-part="envelope" aria-hidden="true" className="letter-envelope">
            <Picture>
              <Pocket look={look} line={2.5} />
            </Picture>
            <div data-part="shut" className="letter-flap">
              <Picture height={ENVELOPE.flap}>
                <FlapShut look={look} line={2.5} />
              </Picture>
            </div>
          </div>
          {look.stamp && (
            <div data-part="face" aria-hidden="true" className="letter-envelope">
              <Picture>
                <Front look={look} line={3} />
              </Picture>
            </div>
          )}
        </div>
      </div>
      <div data-part="foot" className="letter-foot">
        {failed && (
          <p role="alert" className="w-full text-center text-[15px] leading-[1.45] font-semibold text-white">
            This browser couldn&apos;t remove it. The letter is still in your jar.
          </p>
        )}
        {asking ? (
          // Staying is where the first button was, so that a double tap doesn't remove anything.
          <div role="group" aria-label="Remove this letter for good?" className="contents">
            <button key="keep" type="button" autoFocus onClick={() => ask(false)} className="jar-button flex-1 bg-[#f2be3a]">
              Keep it
            </button>
            <button key="yes" type="button" onClick={remove} className="jar-button bg-[#fffaf0]">
              Yes, remove it
            </button>
          </div>
        ) : (
          <>
            <button key="change" type="button" onClick={onChange} className="jar-button bg-[#fffaf0]">
              Change
            </button>
            <button key="remove" type="button" onClick={() => ask(true)} className="jar-button bg-[#fffaf0]">
              Remove
            </button>
            <button key="back" type="button" autoFocus onClick={putBack} className="jar-button flex-1 bg-[#f2be3a]">
              Put it back
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
