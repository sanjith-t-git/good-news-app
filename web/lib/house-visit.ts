let fromHouse = false;

/** Called as the reader goes from the treehouse to the jar or the passport, so that the way back is one step back. */
export function goingFromHouse() {
  fromHouse = true;
}
export function cameFromHouse() {
  const was = fromHouse;
  fromHouse = false;
  return was;
}
