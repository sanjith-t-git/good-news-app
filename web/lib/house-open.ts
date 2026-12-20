/** The house is being built. Until it holds readers' own stories, only builds made with this
 * setting have the page and its place in the menu. */
export const HOUSE_OPEN = process.env.NEXT_PUBLIC_HOUSE === "1";
