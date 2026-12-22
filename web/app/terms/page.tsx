import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Part, Prose } from "@/components/prose";

export const metadata: Metadata = { title: "Terms" };

export default function Terms() {
  return (
    <>
      <PageHeader title="Terms" line="What to expect from Goody, and what we ask of you." />
      <Prose changed="December 22, 2026">
        <Part title="What Goody is">
          <p>
            Goody is a free project run by one person. It gathers hopeful news from around the world and follows each
            story until it is finished. By using it you agree to what is on this page.
          </p>
        </Part>
        <Part title="The news belongs to the people who reported it">
          <p>
            Goody shows headlines and short descriptions, and links to the full article. Those belong to the outlets
            named beside them, and what they write is theirs, not ours. The pictures are drawings of a story&apos;s
            subject, not photos of what happened.
          </p>
          <p>If you run one of these outlets and want your articles left out, write to us and we will take them out.</p>
        </Part>
        <Part title="We can be wrong">
          <p>
            Stories are chosen, grouped, sorted by country and followed mostly by software. It can miss an update, put
            a story in the wrong place, or call it finished too early. Please open the article itself before you rely
            on something you read here, and don&apos;t use Goody for medical, legal or money decisions.
          </p>
        </Part>
        <Part title="Your account and your letters">
          <p>
            Accounts are for people aged 13 and older. What you write for your jar stays yours. You allow us only to
            keep it for you and show it back to you. Keep a copy of anything you couldn&apos;t bear to lose. What we
            keep and why is on the{" "}
            <Link href="/privacy" className="font-semibold underline underline-offset-2">
              privacy page
            </Link>
            , and you can delete your account at any time.
          </p>
        </Part>
        <Part title="What we ask of you">
          <ul>
            <li>Don&apos;t try to break Goody, get into other people&apos;s accounts, or flood it with made-up visits.</li>
            <li>Don&apos;t copy stories from it by the thousand with a program. The outlets are a better source.</li>
          </ul>
          <p>We may close an account that does this.</p>
        </Part>
        <Part title="No promises">
          <p>
            Goody comes as it is. It may change, be out of reach for a while, or end one day. As far as the law
            allows, we aren&apos;t liable for losses that come from using it.
          </p>
        </Part>
      </Prose>
    </>
  );
}
