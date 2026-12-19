// Remembers, until the page is reloaded, whether the reader has seen a list of stories.
let seen = false;
export const markListSeen = () => {
  seen = true;
};
export const cameFromList = () => seen;
