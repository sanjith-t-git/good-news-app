import type { Metadata } from "next";
import Link from "next/link";
import { CountSwitch } from "@/components/count-switch";
import { PageHeader } from "@/components/page-header";
import { Part, Prose } from "@/components/prose";
import { NEEDED, OPTIONAL, type Stored } from "@/lib/stored";

export const metadata: Metadata = { title: "Cookies" };

function List({ of }: { of: Stored[] }) {
  return (
    <ul>
      {of.map((s) => (
        <li key={s.names[0]}>
          {s.what} <span className="text-[13px] text-muted [overflow-wrap:anywhere]">({s.names.join(", ")})</span>
        </li>
      ))}
    </ul>
  );
}

export default function Cookies() {
  return (
    <>
      <PageHeader title="Cookies" line="What your browser remembers." />
      <Prose changed="December 22, 2026">
        <Part title="Goody sets no cookies">
          <p>
            There are no advertising or tracking cookies here, and nothing from other companies runs on our pages.
            Goody does keep notes in your browser&apos;s own storage. The law often treats those like cookies, so here
            is every one of them.
          </p>
        </Part>
        <Part title="What makes Goody work">
          <List of={NEEDED} />
        </Part>
        <Part title="What you can turn off">
          <List of={OPTIONAL} />
          <p>
            The first one goes away when you turn off Stories picked for you on your{" "}
            <Link href="/account" className="font-semibold underline underline-offset-2">
              account page
            </Link>
            . The other two are for counting visits, and this switch is for them:
          </p>
          <CountSwitch />
          <p>
            In the European Union and its neighbors, counting is off until you turn it on. Goody goes by the time zone
            of your device for this, which it doesn&apos;t send anywhere. How the counting works is on the{" "}
            <Link href="/privacy#counting" className="font-semibold underline underline-offset-2">
              privacy page
            </Link>
            .
          </p>
        </Part>
        <Part title="How long it stays">
          <p>
            Until you clear this site&apos;s data in your browser, which removes all of it. Without an account, that also
            removes your followed stories, letters and stamps for good. Signing out removes what is saved in your account.
          </p>
        </Part>
        <Part title="When you sign in">
          <p>
            Signing in takes you to Google&apos;s own page. Google uses cookies there, under{" "}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
              its own privacy policy<span className="sr-only"> (opens in a new tab)</span>
            </a>
            .
          </p>
        </Part>
      </Prose>
    </>
  );
}
