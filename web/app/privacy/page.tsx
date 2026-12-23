import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Part, Prose } from "@/components/prose";
import { RUN_BY } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <>
      <PageHeader title="Privacy" line="What we keep, and why." />
      <Prose changed="December 22, 2026">
        <Part title="Who this is about">
          <p>
            Goody is run by {RUN_BY}, one person, who is responsible for the information described here.
            &ldquo;We&rdquo; on this page means that person.
          </p>
        </Part>
        <Part title="Without an account">
          <p>
            The stories you follow, keep in your treehouse and have seen, your passport stamps and your settings stay in
            your browser on this device. We don&apos;t know who you are. The{" "}
            <Link href="/cookies" className="font-semibold underline underline-offset-2">
              cookies page
            </Link>{" "}
            lists everything that is kept there.
          </p>
        </Part>
        <Part title="Your jar of good moments">
          <p>
            Without an account, what you write for your jar stays in your browser on this device. It is never sent to
            us, so we can&apos;t bring it back if you clear your browser or lose the device. Anyone who uses this browser
            can open it.
          </p>
          <p>
            When you sign in, the letters in your jar move into your account, so they are on all your devices and
            survive a lost phone. No other reader can open them. They are stored in our database like the rest of
            your account, and not locked with a key that only you have, so the person who runs Goody could look at
            them there. We don&apos;t, and nothing in Goody uses what you wrote. Signing out takes saved letters off the
            device.
          </p>
          <p>
            When you take a letter out for good, its words are erased from our database, and only a mark that it is
            gone stays, for your other devices. Locked backup copies of it are gone within 30 days.
          </p>
        </Part>
        <Part title="Stories picked for you">
          <p>
            Goody puts stories you may like higher up. It learns from what you follow, open and scroll past, not from
            how long you read. This happens on your device. The list of stories you opened never leaves it, with or
            without an account. You can turn it off on your{" "}
            <Link href="/account" className="font-semibold underline underline-offset-2">
              account page
            </Link>
            , which also erases that list.
          </p>
        </Part>
        <Part title="With an account">
          <p>Google confirms your email address when you sign in. We never see your password. We keep:</p>
          <ul>
            <li>your email address, and the number Google uses for your account</li>
            <li>when you signed in, with the internet address and browser you used, to protect your account</li>
            <li>the stories you follow and have seen</li>
            <li>your passport stamps: the country, the story that brought it, and when you read it</li>
            <li>the letters in your jar: what you wrote, its day and its picture, and when you last changed it</li>
            <li>your settings</li>
          </ul>
          <p>
            At first, Google also sent us your name and the web address of your picture. If you made your account in
            December 2026, they may still be in it. Write to us and we will erase them.
          </p>
          <p>The stories in your treehouse are not saved to your account yet. They stay on the device where you kept them.</p>
          <p>We use this only to run Goody for you. We can&apos;t see your Gmail, contacts, files or anything else at Google.</p>
        </Part>
        <Part title="If you turn on notifications">
          <p>
            Your browser gives us an address where this device can be reached. We keep it with the stories to tell you
            about, your quiet hours and daily limit, and your time zone, so nothing arrives at night. This works
            without an account, and then we still don&apos;t know who you are. Messages travel through the maker of your
            browser, such as Google, Apple or Mozilla, locked so that only your device can read them. Turning
            notifications off erases all of this. So does not opening Goody for half a year.
          </p>
        </Part>
        <Part title="How we count visits" id="counting">
          <p>
            We want to know how many people use Goody and whether they come back, without knowing who they are. Your
            browser remembers when it was first here and last here. Once a day it tells us only how many days ago
            that was, and we add one to a counter. There is no number or name for you or your device, so we can&apos;t
            follow what one person does.
          </p>
          <p>
            In the same way we count how many people opened a part of Goody, such as the passport, how many follow
            each story, and, on a first visit, which site or shared link brought them. Following a story shows other
            readers a number, never who. None of this is saved with your account.
          </p>
          <p>
            We don&apos;t count browsers that ask not to be tracked, with Do Not Track or Global Privacy Control. In the
            European Union and its neighbors we count only if you turn it on. Anyone can turn it off on the{" "}
            <Link href="/cookies" className="font-semibold underline underline-offset-2">
              cookies page
            </Link>
            .
          </p>
        </Part>
        <Part title="What we don't do">
          <p>No ads, no selling or sharing your information, and no trackers, ours or anyone else&apos;s.</p>
        </Part>
        <Part title="Who helps us run Goody">
          <p>
            Supabase stores the accounts, in the United States. Vercel delivers the website. Like
            any web host, both see the internet address of visitors for a short time. Google handles the sign-in. GitHub stores the
            locked backups.
          </p>
        </Part>
        <Part title="How long we keep it">
          <ul>
            <li>What is in your account: until you take it out or delete the account.</li>
            <li>A device with notifications: until you turn them off, or don&apos;t open Goody for half a year.</li>
            <li>Locked backup copies: 30 days.</li>
            <li>The totals from counting visits: as long as Goody runs. They say nothing about any one person.</li>
          </ul>
        </Part>
        <Part title="Why we may use it">
          <p>
            Some countries ask for a legal reason. For your account and what is in it, the reason is that you asked us
            to keep it. For notifications, and for counting visits in the European Union, it is that you said yes, which
            you can take back at any time. For keeping accounts safe, and for counting visits elsewhere, it is our
            interest in a site that is secure and useful.
          </p>
        </Part>
        <Part title="Your choices">
          <p>
            Wherever you live, you can ask us what we hold about you, get a copy, have it corrected or erased, or tell us
            to stop using it. Write to us from the email address of your account, and we will answer within a month. It
            costs nothing. If you are not happy with the answer, you can complain to the privacy authority where you
            live.
          </p>
        </Part>
        <Part title="Erasing it">
          <p>
            Delete my account, on your{" "}
            <Link href="/account" className="font-semibold underline underline-offset-2">
              account page
            </Link>
            , erases everything above from our database right away. Locked backup copies, which we keep
            in case something breaks, are gone within 30 days. You can also remove Goody from your Google
            account&apos;s list of connected apps.
          </p>
        </Part>
        <Part title="Age">
          <p>
            Goody is made for a general audience, and accounts are for people aged 13 and older. If you think a younger
            child has made one, write to us and we will delete it.
          </p>
        </Part>
        <Part title="When this page changes">
          <p>
            We change the date at the top. If a change affects what we do with your account, we will say so in Goody
            before it starts.
          </p>
        </Part>
      </Prose>
    </>
  );
}
