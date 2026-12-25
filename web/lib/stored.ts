// Everything Goody writes down in a reader's browser, for the cookies page. A test compares this with
// the code, so nothing can be stored without being named here (tests/unit/stored.test.ts).

export type Stored = { names: string[]; what: string };

/** What a reader asked for, or what makes a page work. */
export const NEEDED: Stored[] = [
  { names: ["goody.following"], what: "The stories you follow." },
  { names: ["goody.kept"], what: "The stories in your treehouse." },
  { names: ["goody.moments"], what: "The letters in your jar." },
  { names: ["goody.stamps"], what: "The stamps in your passport." },
  { names: ["goody.acorns"], what: "The acorns you found." },
  { names: ["goody.settings"], what: "Your sounds, your colors, and whether stories are picked for you." },
  { names: ["goody.view", "goody.room"], what: "How you like the page laid out on a wide screen." },
  { names: ["goody.seen", "goody.led"], what: "The stories you have seen, so that new ones come first." },
  { names: ["goody.news"], what: "Which updates of your stories you have seen, for the red dot." },
  { names: ["goody.push"], what: "Your choices for notifications." },
  { names: ["goody.tour"], what: "That you have had the welcome tour, so it doesn't come back." },
  { names: ["goody.visits", "goody.install"], what: "Whether Goody has already offered to go on your home screen, and your answer." },
  { names: ["goody.session", "goody.signin"], what: "Your sign-in. Only there if you sign in." },
  {
    names: ["goody.account", "goody.treehouse.account", "goody.outbox", "goody.moments.account", "goody.moments.outbox", "goody.moments.kept."],
    what: "Changes on their way to your account, and whose they are. Only there if you sign in.",
  },
  { names: ["goody.uncounted"], what: "Your choice about being counted." },
];
/** Can be turned off. */
export const OPTIONAL: Stored[] = [
  { names: ["goody.taste"], what: "What you follow, open and scroll past, to put stories you may like higher up. It stays on this device." },
  { names: ["goody.count"], what: "The days you were first here and last here, and which parts of Goody you used that day." },
  { names: ["goody.counted"], what: "Which of the stories you follow are in the totals already." },
];
