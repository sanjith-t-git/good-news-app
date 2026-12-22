import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Part, Prose } from "@/components/prose";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <>
      <PageHeader title="Privacy" line="What we keep, and why." />
      <Prose changed="December 22, 2026">
        <Part title="Without an account">
          <p>
            The stories you follow, keep in your treehouse and have seen, your passport stamps and your settings stay in
            your browser on this device. We don&apos;t know who you are.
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
          <p>Google tells us who you are when you sign in. We never see your password. We keep:</p>
          <ul>
            <li>your name, email address and the web address of your Google picture, which Google sends with the sign-in. We don&apos;t show the picture.</li>
            <li>when you signed in, with the internet address and browser you used, to protect your account</li>
            <li>the stories you follow and have seen</li>
            <li>your passport stamps: the country, the story that brought it, and when you read it</li>
            <li>the letters in your jar: what you wrote, its day and its picture, and when you last changed it</li>
            <li>your settings</li>
          </ul>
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
        <Part title="How we count visits">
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
          <p>We don&apos;t count browsers that ask not to be tracked.</p>
        </Part>
        <Part title="What we don't do">
          <p>No ads, no selling or sharing your information, and no trackers, ours or anyone else&apos;s.</p>
        </Part>
        <Part title="Who helps us run Goody">
          <p>
            Supabase stores the accounts, in the United States. Vercel delivers the website and, like any web host,
            sees the internet address of its visitors for a short time. Google handles the sign-in. GitHub stores the
            locked backups.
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
          <p>Accounts are for people aged 13 and older.</p>
        </Part>
      </Prose>
    </>
  );
}
