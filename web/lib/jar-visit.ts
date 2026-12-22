let fromHouse = false;

/** Called as the reader goes from the treehouse to the jar, so that the way back is one step back. */
export function goingToJar() {
  fromHouse = true;
}
export function cameFromHouse() {
  const was = fromHouse;
  fromHouse = false;
  return was;
}
