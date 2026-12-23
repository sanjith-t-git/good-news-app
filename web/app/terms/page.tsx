import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Part, Prose } from "@/components/prose";
import { RUN_BY } from "@/lib/site";

export const metadata: Metadata = { title: "Terms" };

export default function Terms() {
  return (
    <>
      <PageHeader title="Terms" line="What to expect, and what we ask." />
      <Prose changed="December 22, 2026">
        <Part title="What Goody is">
          <p>
            Goody is a free project run by one person, {RUN_BY}. It gathers hopeful news from around the world and follows each
            story until it is finished. By using it you agree to what is on this page.
          </p>
        </Part>
        <Part title="The news belongs to the people who reported it">
          <p>
            Goody shows headlines, sometimes with a sentence from the article&apos;s description, and links to the full article. Those belong to the outlets
            named beside them, and what they write is theirs, not ours. The pictures are drawings of a story&apos;s
            subject, not photos of what happened.
          </p>
          <p>If you run one of these outlets and want your articles left out, write to us and we will take them out.</p>
          <p>
            Goody&apos;s own drawings, texts and design belong to the person who runs it. You are welcome to share links
            to any page.
          </p>
        </Part>
        <Part title="Reporting a copyright problem" id="copyright">
          <p>If something here uses your work in a way it shouldn&apos;t, write to us with:</p>
          <ul>
            <li>what your work is, and where it was published</li>
            <li>the link to the page on Goody</li>
            <li>your name and how to reach you</li>
            <li>a sentence saying that you believe in good faith that this use isn&apos;t allowed by you, your agent or the law</li>
            <li>a sentence saying that what you wrote is accurate and, under penalty of perjury, that you own the work or may act for its owner</li>
            <li>your signature, for which typing your full name is enough</li>
          </ul>
          <p>We will look at it and take out what shouldn&apos;t be here.</p>
        </Part>
        <Part title="We can be wrong">
          <p>
            Stories are chosen, grouped, sorted by country and followed mostly by software, and &ldquo;The story so
            far&rdquo; is written with AI. It can miss an update, put
            a story in the wrong place, or call it finished too early. Please open the article itself before you rely
            on something you read here, and don&apos;t use Goody for medical, legal or money decisions.
          </p>
        </Part>
        <Part title="Payments and refunds" id="refunds">
          <p>
            Goody is free. It sells nothing, takes no payments and has no subscriptions, so there is nothing to refund. If
            someone asks you for money in Goody&apos;s name, it isn&apos;t us.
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
            allows, we aren&apos;t liable for losses that come from using it. Nothing here takes away rights that the law
            where you live gives you.
          </p>
        </Part>
        <Part title="When this page changes">
          <p>
            We change the date at the top. If a change matters for your account, we will say so in Goody before it
            starts. If one part of this page turns out not to hold, the rest still does.
          </p>
        </Part>
      </Prose>
    </>
  );
}
