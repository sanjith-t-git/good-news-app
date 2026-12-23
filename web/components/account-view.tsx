"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { deleteAccount, signIn, signOut, useAccount, type Account, type Problem } from "@/lib/account";
import { topicLabel } from "@/lib/present";
import { reorder } from "@/lib/seen";
import { changeSettings, useSettings, type Theme } from "@/lib/settings";
import { startTour } from "@/lib/tour";
import { play } from "@/lib/sound";
import { favorites, forgetTaste } from "@/lib/taste";
import { Icon } from "./icons";
import { InstallRow } from "./install";
import { NotifyRow } from "./notify";
import { closeSheet, Sheet } from "./sheet";

const PROBLEMS: Record<Problem, string> = {
  offline: "We couldn't reach the sign-in. Check your connection, then try again.",
  "not-ready": "Sign-in isn't switched on yet. Everything you follow stays on this device.",
};
const SYNC = {
  busy: "Saving your stories",
  done: "Your stories are saved in your account",
  late: "Some changes aren't saved yet. We'll keep trying.",
};

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function SignedOut() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [missed, setMissed] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const start = async () => {
    if (!agreed) {
      setMissed(true);
      box.current?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    setProblem(await signIn());
    setBusy(false);
  };
  return (
    <section aria-labelledby="sign-in" className="card flex flex-col gap-3 p-4">
      <h2 id="sign-in" className="text-[21px] leading-[1.2]">
        Keep your stories on every device
      </h2>
      <p className="text-[15px] leading-[1.45] text-muted">
        Sign in, and what you follow and the letters in your jar move with you. You can keep reading without an account.
      </p>
      <label className="flex min-h-11 items-start gap-3 text-[15px] leading-[1.45]">
        <input
          ref={box}
          type="checkbox"
          checked={agreed}
          aria-describedby={missed ? "agree-first" : undefined}
          aria-invalid={missed || undefined}
          onChange={(e) => {
            setAgreed(e.target.checked);
            setMissed(false);
          }}
          className="mt-px size-6 flex-none accent-(--go)"
        />
        <span>
          I&apos;m 13 or older, and I agree to the{" "}
          <Link href="/terms" className="font-semibold underline underline-offset-2">
            terms
          </Link>
          .
        </span>
      </label>
      {missed && (
        <p id="agree-first" role="alert" className="text-sm leading-[1.45] font-semibold">
          Please tick this box first.
        </p>
      )}
      <button
        type="button"
        onClick={() => void start()}
        disabled={busy}
        className="btn min-h-[50px] gap-3 border-[1.5px] border-[#747775] bg-white text-[#1f1f1f] disabled:opacity-60"
      >
        <GoogleMark />
        {busy ? "Opening Google" : "Continue with Google"}
      </button>
      {problem && (
        <p role="alert" className="text-sm leading-[1.45]">
          {PROBLEMS[problem]}
        </p>
      )}
      <p className="text-[13px] leading-[1.5] text-muted">
        Google checks your password, so we never see it. We get your email address, not your name or picture. Read{" "}
        <Link href="/privacy" className="font-semibold text-ink underline underline-offset-2">
          what we keep
        </Link>
        .
      </p>
    </section>
  );
}

function SignedIn({ account }: { account: Extract<Account, { state: "in" }> }) {
  const [leaving, setLeaving] = useState<"no" | "busy" | "unsaved">("no");
  const who = account.name ?? account.email ?? "Reader";
  const leave = async (anyway: boolean) => {
    setLeaving("busy");
    const left = await signOut(anyway).catch(() => false);
    setLeaving(left ? "no" : "unsaved");
  };
  return (
    <section aria-label="Your account" className="card flex flex-col gap-3.5 p-4">
      <div className="flex items-center gap-3.5">
        <span aria-hidden="true" className="flex size-[52px] flex-none items-center justify-center rounded-full bg-sun text-[22px] font-bold text-on-sun">
          {[...who][0].toUpperCase()}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-[21px] leading-[1.25]">{who}</h2>
          {account.name && account.email && <p className="truncate text-sm text-muted">{account.email}</p>}
        </div>
      </div>
      <p role="status" className="flex items-center gap-2 text-sm leading-[1.4] text-muted">
        {account.sync === "done" && <Icon name="check" size={18} weight={2.4} />}
        {SYNC[account.sync]}
      </p>
      {leaving === "unsaved" ? (
        <div role="alert" className="flex flex-col gap-2.5">
          <p className="text-sm leading-[1.45]">
            Your last changes couldn&apos;t be saved. If you sign out now, they&apos;re lost.
          </p>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => setLeaving("no")} className="btn btn-sun flex-1">
              Stay signed in
            </button>
            <button type="button" onClick={() => void leave(true)} className="btn btn-ghost flex-1">
              Sign out
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={leaving === "busy"}
          onClick={() => void leave(false)}
          className="btn btn-ghost self-start disabled:opacity-60"
        >
          Sign out
        </button>
      )}
    </section>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: "system", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const never = () => () => {};

function Personal({ on }: { on: boolean }) {
  // Read as text, so that it only counts as changed when the topics are others.
  const liked = useSyncExternalStore(
    never,
    () => favorites().map((t) => topicLabel(t, true)).join(", "),
    () => "",
  );
  const line = !on
    ? "Off. Everyone gets this order."
    : liked
      ? `You seem to like: ${liked}.`
      : "Goody learns from what you follow and open.";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Stories picked for you"
      aria-describedby="personal-line"
      onClick={() => {
        if (on) forgetTaste();
        changeSettings({ personal: !on });
        reorder();
      }}
      className="flex min-h-[68px] w-full items-center gap-3 border-t-[1.5px] border-line py-2.5 text-left text-[15px]"
    >
      <Icon name="heart" size={22} />
      <span className="flex flex-1 flex-col gap-0.5">
        Stories picked for you
        <span id="personal-line" className="text-[13px] leading-[1.4] text-muted">
          {line}
        </span>
      </span>
      <span className={`toggle ${on ? "bg-go" : "bg-line"}`}>
        <span style={{ transform: on ? "translateX(20px)" : undefined }} />
      </span>
    </button>
  );
}

function Settings() {
  const now = useSettings();
  const sounds = now?.sounds ?? true;
  return (
    <section aria-labelledby="settings" className="card flex flex-col px-4 py-2">
      <h2 id="settings" className="pt-2 pb-1 text-[19px]">
        Settings
      </h2>
      <button
        type="button"
        role="switch"
        aria-checked={sounds}
        onClick={() => {
          changeSettings({ sounds: !sounds });
          play("follow"); // silent when it was just turned off
        }}
        className="flex min-h-[56px] w-full items-center gap-3 text-left text-[15px]"
      >
        <Icon name="sound" size={22} />
        <span className="flex-1">Sounds</span>
        <span className={`toggle ${sounds ? "bg-go" : "bg-line"}`}>
          <span style={{ transform: sounds ? "translateX(20px)" : undefined }} />
        </span>
      </button>
      <NotifyRow />
      <Personal on={now?.personal ?? true} />
      <div role="radiogroup" aria-label="Colors" className="flex min-h-[64px] items-center gap-3 border-t-[1.5px] border-line text-[15px]">
        <Icon name="theme" size={22} />
        <span aria-hidden="true" className="flex-1">
          Colors
        </span>
        <span className="flex rounded-full bg-soft p-[3px]">
          {THEMES.map((t) => (
            <label key={t.value} className="theme-pick">
              <input
                type="radio"
                name="theme"
                value={t.value}
                checked={(now?.theme ?? "system") === t.value}
                onChange={() => changeSettings({ theme: t.value })}
                className="sr-only"
              />
              {t.label}
            </label>
          ))}
        </span>
      </div>
      <div className="border-t-[1.5px] border-line">
        <InstallRow />
      </div>
      <button type="button" onClick={startTour} className="flex min-h-[56px] w-full items-center gap-3 border-t-[1.5px] border-line text-left text-[15px]">
        <Icon name="compass" size={22} />
        <span className="flex-1">Take the welcome tour</span>
        <span className="-rotate-90">
          <Icon name="down" size={20} />
        </span>
      </button>
    </section>
  );
}

function DeleteAccount() {
  const sheet = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const erase = async () => {
    setState("busy");
    if (await deleteAccount()) return; // the whole section goes away with the account
    setState("failed");
  };
  return (
    <>
      <button type="button" onClick={() => sheet.current?.showModal()} className={LINK}>
        Delete my account
      </button>
      <Sheet
        sheet={sheet}
        id="delete-title"
        title="Delete your account?"
        foot={
          <>
            <button type="button" onClick={() => closeSheet(sheet.current)} className="btn btn-sun flex-1">
              Keep it
            </button>
            <button
              type="button"
              disabled={state === "busy"}
              onClick={() => void erase()}
              className="btn flex-1 bg-[#a8321f] text-white disabled:opacity-60"
            >
              {state === "busy" ? "Deleting" : "Delete it all"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-2.5 px-1 pb-3 text-[15px] leading-[1.5]">
          <p>This erases your email, the stories you follow and have seen, your passport stamps, the letters in your jar and your settings. It can&apos;t be undone.</p>
          {state === "failed" && <p role="alert">That didn&apos;t work, and nothing was deleted. Check your connection, then try again.</p>}
        </div>
      </Sheet>
    </>
  );
}

const LINK = "flex min-h-11 items-center text-[15px] underline underline-offset-4";

export function AccountView() {
  const account = useAccount();
  return (
    <>
      {account.state === "in" ? (
        <SignedIn account={account} />
      ) : account.state === "out" ? (
        <SignedOut />
      ) : (
        <div role="status" className="bone h-[230px] rounded-[14px]">
          <span className="sr-only">Loading your account</span>
        </div>
      )}
      <div className="contents wide:order-1 wide:row-span-2 wide:block">
        <Settings />
      </div>
      <div className="flex flex-col items-start px-1 wide:order-2">
        <Link href="/privacy" className={LINK}>
          Privacy: what we keep and why
        </Link>
        <Link href="/cookies" className={LINK}>
          Cookies and counting visits
        </Link>
        <Link href="/terms" className={LINK}>
          Terms
        </Link>
        <Link href="/about" className={LINK}>
          About Goody
        </Link>
        {account.state === "in" && <DeleteAccount />}
      </div>
    </>
  );
}
