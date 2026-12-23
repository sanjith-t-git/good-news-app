import type { ReactNode } from "react";
import { SmallPrint } from "./small-print";

// Set where the site is hosted, not in the code, so it can be changed at any time.
const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

/** The pages with small print: about, privacy, cookies and terms. */
export function Prose({ changed, children }: { changed: string; children: ReactNode }) {
  return (
    <main className="flex flex-col gap-6 px-4 pt-3 pb-8 tablet:max-w-[800px] tablet:px-7 tablet:text-base desk:px-9 text-[15px] leading-[1.55] [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
      <p className="text-sm text-muted">Last changed {changed}</p>
      {children}
      {CONTACT && (
        <Part title="Questions">
          <p>
            Write to{" "}
            <a href={`mailto:${CONTACT}`} className="font-semibold underline underline-offset-2">
              {CONTACT}
            </a>
            .
          </p>
        </Part>
      )}
      <SmallPrint className="justify-start! border-t-[1.5px] border-line pt-3" />
    </main>
  );
}

/** `id` is for links that lead straight to this part. */
export function Part({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-4 flex-col gap-2">
      <h2 className="text-[21px] leading-[1.2]">{title}</h2>
      {children}
    </section>
  );
}
