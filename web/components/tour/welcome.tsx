"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Suspense, useEffect } from "react";
import { startTour, tourDue, useTour } from "@/lib/tour";

// Its code is only loaded by someone who sees it.
const Tour = dynamic(() => import("./tour").then((m) => m.Tour), { ssr: false });

function Due() {
  const path = usePathname();
  useEffect(() => {
    if (tourDue(path)) startTour();
  }, [path]);
  return null;
}

export function Welcome() {
  const open = useTour();
  return (
    <>
      <Suspense fallback={null}>
        <Due />
      </Suspense>
      {open && <Tour />}
    </>
  );
}
