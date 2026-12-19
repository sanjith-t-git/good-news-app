"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { finishSignIn, type Finish } from "@/lib/account";
import { Notice } from "./story-bits";

/** The stop between Google's page and the account page. */
export function FinishSignIn() {
  const router = useRouter();
  const [result, setResult] = useState<Finish | null>(null);

  useEffect(() => {
    let here = true;
    void finishSignIn().then((r) => {
      if (!here) return;
      if (r === "in") router.replace("/account");
      else setResult(r);
    });
    return () => {
      here = false;
    };
  }, [router]);

  if (!result) {
    return (
      <p role="status" className="py-10 text-center text-muted">
        Signing you in
      </p>
    );
  }
  const stopped = result === "stopped";
  return (
    <Notice title={stopped ? "You're not signed in" : "That sign-in didn't work"}>
      <p className="text-sm leading-[1.45]">
        {stopped ? "You stopped before finishing. Nothing was saved." : "The link may be old or already used. Please try again."}
      </p>
      <Link href="/account" replace className="btn btn-sun">
        Back to Account
      </Link>
    </Notice>
  );
}
