// Cuts the main subject out of every paper-cut picture, so it can stand on a shelf in the house.
// The pictures are made of named parts, so the sky, hills and other surroundings are left out.
// Run it after drawing a new picture: E2E_CHANNEL=chrome node scripts/cut-souvenirs.mjs

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const FROM = new URL("../public/art/", import.meta.url);
const TO = new URL("../public/souvenirs/", import.meta.url);

const SURROUNDINGS = [
  "sun", "cloud", "hills", "snowflakes", "stars", "star", "rays", "lake", "sea", "sand", "waves", "soil",
  "grass", "leaves", "tracks", "window", "trees", "curtain", "carrot", "path", "doves", "floor", "far",
  "doorknob",
];
/** Pictures where the subject is only some of the parts. */
const ONLY = {
  angeltree: ["tree", "tag", "star", "gift"],
  baby: ["baby"],
  basket: ["handle", "bread", "carrot", "apple", "fruit", "basket"],
  bee: ["bee", "wings"],
  blocks: ["block", "roof"],
  books: ["book", "openbook", "apple"],
  cake: ["stand", "cake", "candle"],
  calf: ["body", "ears", "head", "eyes", "tuft", "bell"],
  clinic: ["clinic"],
  cottage: ["smoke", "chimney", "cottage", "doorway", "door", "window"],
  dna: ["helix"],
  drums: ["drum"],
  ferriswheel: ["legs", "rim", "cabin", "hub"],
  firefighter: ["person"],
  garden: ["wateringcan"],
  gifts: ["christmastree", "star", "baubles", "gift"],
  granny: ["chair", "person", "blanket", "hand"],
  guitar: ["guitar"],
  hands: ["hand", "heart"],
  hedgehog: ["hedgehog"],
  hospitalbed: ["bed", "pillow", "child", "teddy", "blanket", "arm"],
  houses: ["house", "bunting"],
  jar: ["jar", "coins", "label"],
  letter: ["envelope", "letter", "front"],
  lighthouse: ["lighthouse", "rocks"],
  nurse: ["person"],
  officer: ["person"],
  owl: ["owl"],
  petbowl: ["sitting", "bowl"],
  planet: ["planet", "ring"],
  runner: ["runner"],
  sapling: ["sapling"],
  skydiver: ["jumper"],
  squirrel: ["squirrel"],
  swan: ["swan", "head"],
  teddy: ["feet", "body", "arm", "ears", "head", "eyes", "nose", "bow"],
  telescope: ["telescope"],
  temple: ["steps", "roof", "columns"],
  toybox: ["ball", "robot", "kite", "box"],
  turbines: ["tower", "blades"],
  turtle: ["turtle"],
  wheelchair: ["person", "ball"],
};
/** Shapes without a part name that only decorate the space around the subject, as a selector for each picture. */
const DECORATION = {
  bandage: "*",
  hospital: "*",
  mountains: "*",
  stethoscope: "*",
  teddies: "*",
  tooth: '[fill="#F2BE3A"]',
};
/** Pictures that show the subject several times, where one is enough. */
const ONE = ["turtle"];
/** Scenes with no single thing to pick up. They are shown as framed pictures instead. */
const SCENES = ["farm", "forest", "lights", "ornaments", "reef", "stockings", "table"];

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL });
const page = await browser.newPage();
rmSync(TO, { recursive: true, force: true });
mkdirSync(TO, { recursive: true });
const shapes = {};
for (const file of readdirSync(FROM).filter((f) => f.endsWith(".svg")).sort()) {
  const name = file.replace(".svg", "");
  if (SCENES.includes(name)) continue;
  await page.setContent(`<body style="margin:0">${readFileSync(new URL(file, FROM), "utf8")}</body>`);
  const cut = await page.evaluate(
    ({ surroundings, only, one, decoration }) => {
      const svg = document.querySelector("svg");
      // Some eyes, lamps and other details have no part name. The background is drawn first, so a nameless
      // shape drawn after the subject has begun belongs to it, unless it is ground as wide as the picture.
      let begun = false;
      for (const el of [...svg.children]) {
        if (el.tagName === "defs") continue;
        const part = el.getAttribute("data-part");
        const keep = part
          ? only ? only.includes(part) : !surroundings.includes(part)
          : begun && el.getBBox().width < 350 && !(decoration && el.matches(decoration));
        if (!keep) el.remove();
        else if (part) begun = true;
      }
      if (one) svg.querySelectorAll(":scope > g ~ g").forEach((el) => el.remove());
      const { x, y, width, height } = svg.getBBox();
      const edge = 5; // room for the shadow
      const left = Math.max(0, x - edge);
      const top = Math.max(0, y - edge);
      const w = Math.round(Math.min(360, x + width + edge) - left);
      const h = Math.round(Math.min(220, y + height + edge) - top);
      svg.setAttribute("viewBox", `${left.toFixed(1)} ${top.toFixed(1)} ${w} ${h}`);
      svg.setAttribute("width", w);
      svg.setAttribute("height", h);
      svg.removeAttribute("preserveAspectRatio");
      return { w, h, text: new XMLSerializer().serializeToString(svg) };
    },
    { surroundings: SURROUNDINGS, only: ONLY[name], one: ONE.includes(name), decoration: DECORATION[name] },
  );
  if (!(cut.w > 10)) throw new Error(`Nothing left of ${name}`);
  writeFileSync(new URL(file, TO), `${cut.text}\n`);
  shapes[name] = [cut.w, cut.h];
}
await browser.close();
const rows = Object.entries(shapes).map(([name, size]) => `  "${name}": [${size.join(", ")}]`);
writeFileSync(new URL("../lib/souvenirs.json", import.meta.url), `{\n${rows.join(",\n")}\n}\n`);
console.log(`${rows.length} souvenirs`);
