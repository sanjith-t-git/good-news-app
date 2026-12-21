/** The treehouse is open. A build made with NEXT_PUBLIC_HOUSE=0 leaves out the page, its place in the
 * menu and the Keep button. */
export const HOUSE_OPEN = process.env.NEXT_PUBLIC_HOUSE !== "0";
/** Shows made-up rooms to a reader who has kept nothing, to check the drawing and for the tests. */
export const HOUSE_SAMPLE = process.env.NEXT_PUBLIC_HOUSE_SAMPLE === "1";
