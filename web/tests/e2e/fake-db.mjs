// A stand-in for the story database, so browser tests and design work run without the real one.
// Understands only the filters the site uses.
//
//   node tests/e2e/fake-db.mjs 3101 [stories.json]

import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const [port = "3101", file = new URL("./stories.json", import.meta.url)] = process.argv.slice(2);
const stories = JSON.parse(readFileSync(file, "utf8"));

createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://localhost");
  if (pathname !== "/rest/v1/stories") {
    res.writeHead(pathname === "/" ? 200 : 404).end();
    return;
  }
  let rows = stories;
  for (const field of ["id", "category", "region", "country"]) {
    const f = searchParams.get(field);
    if (f?.startsWith("eq.")) rows = rows.filter((s) => String(s[field]) === f.slice(3));
    if (f?.startsWith("in.(")) {
      const wanted = f.slice(4, -1).split(",");
      rows = rows.filter((s) => wanted.includes(String(s[field])));
    }
  }
  rows = [...rows].sort((a, b) => b.last_update_at.localeCompare(a.last_update_at));
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(rows.slice(0, Number(searchParams.get("limit") ?? 1000))));
}).listen(Number(port));
