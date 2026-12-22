import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";
import { isCompleted, placeName, standingOf, topicLabel } from "@/lib/present";
import { getStory } from "@/lib/stories";

// The picture that comes with a shared link to a story: its paper picture, and what it is about.

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A story on Goody";

/** Goody's own letters. next/font keeps them in a form that can't be drawn into a picture, so they are
 * asked for once in another one. Without them the picture is still made, with plain ones. */
async function letters(): Promise<string | null> {
  "use cache";
  cacheLife("max");
  try {
    const css = await fetch("https://fonts.googleapis.com/css2?family=Lexend:wght@700", { signal: AbortSignal.timeout(4000) });
    const address = (await css.text()).match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.ttf)\)/)?.[1];
    if (!address) throw new Error("no font");
    const font = await fetch(address, { signal: AbortSignal.timeout(4000) });
    if (!font.ok) throw new Error("no font");
    return Buffer.from(await font.arrayBuffer()).toString("base64");
  } catch {
    cacheLife("minutes"); // tried again soon
    return null;
  }
}

const picture = async (name: string) =>
  `data:image/svg+xml;base64,${(await readFile(join(process.cwd(), "public/art", `${name}.svg`))).toString("base64")}`;

const ACORN = `data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="64" height="64" stroke="#13241b" stroke-width="2"><path d="M16 6Q16 3 19.5 2" fill="none" stroke-linecap="round"/><path d="M8 14Q8 27 16 29.5 24 27 24 14Z" fill="#d08a4e" stroke-linejoin="round"/><path d="M4.5 14.5Q5 6 16 6 27 6 27.5 14.5Z" fill="#8a5a3a" stroke-linejoin="round"/></svg>`,
).toString("base64")}`;

export default async function StoryPicture({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const story = /^\d{1,12}$/.test(id) ? await getStory(Number(id)).catch(() => null) : null;
  const font = await letters();
  const title = story?.title ?? "Hopeful news, followed to the end";
  const about = story
    ? [story.country ? placeName(story.country).name : null, topicLabel(story.category)].filter(Boolean).join(" · ")
    : "Goody";
  const state = !story ? null : isCompleted(story) ? "Story completed" : standingOf(story).name;
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#f3f5ee", color: "#13241b" }}>
        <img src={await picture(story?.picture ?? "forest")} alt="" width={540} height={630} style={{ objectFit: "cover" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 660, padding: "46px 52px 44px", borderLeft: "6px solid #13241b" }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 40 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 66, height: 66, marginRight: 18, borderRadius: 18, background: "#f2be3a" }}>
              <img src={ACORN} alt="" width={48} height={48} />
            </div>
            Goody
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ color: "#4e5e54", fontSize: 27, marginBottom: 18 }}>{about}</div>
            <div style={{ display: "block", fontSize: title.length > 90 ? 42 : title.length > 55 ? 48 : 56, lineHeight: 1.18, lineClamp: 5 }}>{title}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", fontSize: 27 }}>
            {state && (
              <div style={{ display: "flex", padding: "9px 24px", border: "3px solid #13241b", borderRadius: 40, background: "#f2be3a" }}>{state[0].toUpperCase() + state.slice(1)}</div>
            )}
          </div>
        </div>
      </div>
    ),
    { ...size, ...(font && { fonts: [{ name: "Lexend", data: Buffer.from(font, "base64"), weight: 700 as const }] }) },
  );
}
