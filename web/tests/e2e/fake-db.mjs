// A stand-in for the story database, so browser tests and design work run without the real one.
// Understands only the filters the site uses. It also plays the part of the sign-in: instead of
// Google's page it shows its own, where anyone can be picked. Nothing is kept after it stops.
//
//   node tests/e2e/fake-db.mjs 3101 [stories.json]

import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const [port = "3101", file = new URL("./stories.json", import.meta.url)] = process.argv.slice(2);
const stories = JSON.parse(readFileSync(file, "utf8"));

const people = new Map(); // email -> a person and everything saved for them
const passes = new Map(); // one-time pass -> who it is for, and the request it answers
const refreshes = new Map(); // refresh token -> email
const devices = new Map(); // push address -> what that browser saved
const counts = []; // every visit, use and follow that was counted
const PUSH_KEY = process.env.PUSH_KEY ?? "BM4JpYQk0l9sU0mJ7PjX2lQxkMZyqgqyqO5kq5mE2qJr8cVh0tQbYp3s1uTqgqXyWm7nD4vLw9fZ2rKx6eHc8aA";
const keys = new Map(); // access token -> email

function person(email, name) {
  if (!people.has(email)) {
    const profile = { sounds: true, theme: "system", settings_at: null };
    people.set(email, { id: randomUUID(), email, name, profile, follows: [], seen: [], stamps: [], moments: [], kept: [], acorns: [] });
  }
  return people.get(email);
}

function session(p) {
  const part = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access_token = `${part({ alg: "none" })}.${part({ sub: p.id, exp, jti: randomUUID() })}.test`;
  const refresh_token = randomUUID();
  keys.set(access_token, p.email);
  refreshes.set(refresh_token, p.email);
  const user = { id: p.id, aud: "authenticated", email: p.email, app_metadata: {}, user_metadata: { full_name: p.name }, created_at: "2026-12-18T00:00:00Z" };
  return { access_token, refresh_token, token_type: "bearer", expires_in: 3600, expires_at: exp, user };
}

const day = (ago) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
const NUMBERS = {
  today: day(0),
  days: Array.from({ length: 30 }, (_, i) => ({ day: day(29 - i), all: i < 8 ? 0 : (i * 7) % 23 + i, new: i < 8 ? 0 : (i * 5) % 11 })),
  week: 96, week_before: 71, month: 214, ever: 214,
  returned: { next_day: { of: 190, came: 41 }, first_week: { of: 130, came: 52 }, second_week: { of: 0, came: 0 } },
  sources: [{ source: "reddit", visits: 120 }, { source: "direct", visits: 63 }, { source: "github.com", visits: 31 }],
  uses: { story: 64, house: 22, jar: 9, passport: 18, tour: 40, tour_skipped: 12 },
  stories: [{ id: 2, title: "Village clinic opens its doors", status: "new", followers: 12, accounts: 3 }, { id: 1, title: "Sea turtle hatchlings return to a restored beach", status: "developing", followers: 5, accounts: 1 }],
  accounts: 14, notified: 6,
};
const clean = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function picker(query) {
  const hidden = [...query].map(([k, v]) => `<input type="hidden" name="${clean(k)}" value="${clean(v)}">`).join("");
  return `<!doctype html><meta name="viewport" content="width=device-width"><title>Pretend sign-in</title>
<style>body{font:17px system-ui;max-width:420px;margin:40px auto;padding:0 20px}button,input{font:inherit;width:100%;box-sizing:border-box;padding:13px;margin:6px 0}</style>
<h1>Pretend sign-in</h1><p>For testing only. This is not Google, and these people are made up. Who are you?</p>
<form action="/auth/v1/pick">${hidden}<button name="email" value="ada@example.com">Ada Example</button><button name="email" value="ben@example.com">Ben Example</button></form>
<form action="/auth/v1/pick">${hidden}<input name="email" aria-label="Someone else" placeholder="someone@example.com"><button>Continue</button></form>
<form action="/auth/v1/pick">${hidden}<button name="cancel" value="1">Cancel</button></form>`;
}

/** Answers everything to do with accounts. Returns false for anything else. */
async function accounts(req, res, pathname, query) {
  const answer = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body === undefined ? undefined : JSON.stringify(body));
    return true;
  };
  let text = "";
  for await (const piece of req) text += piece;
  const body = text.startsWith("{") ? JSON.parse(text) : {};

  if (pathname === "/auth/v1/settings") return answer(200, { external: { google: true } });
  if (pathname === "/google") {
    res.writeHead(200, { "content-type": "text/html" }).end(picker(query));
    return true;
  }
  if (pathname === "/auth/v1/pick") {
    const back = new URL(query.get("redirect_uri"));
    const out = new URLSearchParams({ state: query.get("state") });
    if (query.get("cancel")) out.set("error", "access_denied");
    else {
      const email = query.get("email") || "someone@example.com";
      const first = email.split("@")[0];
      const pass = randomUUID();
      person(email, `${first[0].toUpperCase()}${first.slice(1)} Example`);
      passes.set(pass, { email, nonce: query.get("nonce") });
      out.set("id_token", pass);
    }
    back.hash = out;
    res.writeHead(302, { location: back.href }).end();
    return true;
  }
  if (pathname === "/auth/v1/token") {
    if (query.get("grant_type") === "id_token") {
      const pass = passes.get(body.id_token);
      passes.delete(body.id_token);
      const right = pass && createHash("sha256").update(body.nonce).digest("hex") === pass.nonce;
      return right ? answer(200, session(people.get(pass.email))) : answer(400, { error_code: "bad_id_token", msg: "no" });
    }
    const p = people.get(refreshes.get(body.refresh_token));
    return p ? answer(200, session(p)) : answer(400, { error_code: "refresh_token_not_found", msg: "no" });
  }

  // Notifications are open to everyone. A test reads back what was saved at /devices.
  if (pathname === "/devices") return answer(200, [...devices.values()]);
  if (pathname === "/rest/v1/rpc/push_key") return answer(200, PUSH_KEY);
  if (pathname === "/rest/v1/rpc/remove_push_device") {
    devices.delete(body.p_endpoint);
    return answer(204);
  }
  const key = req.headers.authorization?.replace("Bearer ", "");
  const me = people.get(keys.get(key));
  // Counting is open to everyone too, and is read back at /counts. Ada runs this copy of Goody.
  if (pathname === "/counts") return answer(200, counts);
  if (/\/rpc\/count_/.test(pathname)) {
    counts.push({ what: pathname.split("/").at(-1), ...body });
    for (const s of stories) {
      s.device_follower_count ??= 0;
      s.device_follower_count += Number(!!body.p_on?.includes(s.id)) - Number(!!body.p_off?.includes(s.id));
    }
    return answer(204);
  }
  if (pathname === "/rest/v1/rpc/other_followers") {
    const s = stories.find((s) => s.id === body.p_story);
    const mine = Number(!!body.p_counted);
    return answer(200, s ? s.follower_count + (s.device_follower_count ?? 0) - mine : null);
  }
  if (pathname === "/rest/v1/rpc/site_numbers") {
    return me?.email === "ada@example.com" ? answer(200, NUMBERS) : answer(403, { code: "42501", message: "no" });
  }
  if (pathname === "/auth/v1/logout") {
    keys.delete(key);
    return answer(204);
  }
  const name = pathname.match(/^\/rest\/v1\/(follows|seen_stories|passport_stamps|profiles|rpc\/merge_follows|rpc\/merge_seen|rpc\/merge_stamps|good_moments|rpc\/merge_moments|kept_stories|rpc\/merge_keeps|found_acorns|rpc\/merge_acorns|rpc\/delete_my_account)$/)?.[1];
  if (pathname === "/rest/v1/rpc/save_push_device") {
    devices.set(body.p_endpoint, { ...body, email: me?.email ?? null });
    return answer(204);
  }
  if (!name) return false;
  if (!me) return answer(401, { message: "permission denied" });
  const add = (list, ids) => [...ids.filter((id) => !list.includes(id) && stories.some((s) => s.id === id)), ...list];
  if (name === "rpc/merge_follows") me.follows = add(me.follows, body.p_ids);
  else if (name === "rpc/merge_seen") me.seen = add(me.seen, [...body.p_ids].reverse());
  else if (name === "rpc/merge_stamps") {
    body.p_ids.forEach((id, i) => {
      const country = stories.find((s) => s.id === id)?.country;
      const had = me.stamps.find((s) => s.country === country);
      if (!country || (had && had.stamped_at <= body.p_times[i])) return;
      me.stamps = [...me.stamps.filter((s) => s !== had), { country, first_story_id: id, stamped_at: body.p_times[i] }];
    });
  } else if (name === "rpc/merge_moments") {
    for (const { at, removed = false, ...m } of body.p_moments) {
      const had = me.moments.find((o) => o.id === m.id);
      const changed_at = new Date(Math.min(Date.parse(at), Date.now())).toISOString();
      if (had ? had.changed_at >= changed_at : removed) continue;
      me.moments = [...me.moments.filter((o) => o !== had), { ...m, changed_at, removed }];
    }
  } else if (name === "good_moments") {
    const after = query.get("id")?.slice(3) ?? "";
    const rows = me.moments.filter((m) => !m.removed && m.id > after).sort((a, b) => (a.id < b.id ? -1 : 1));
    return answer(200, rows.slice(0, Number(query.get("limit"))));
  } else if (name === "rpc/merge_keeps") {
    body.p_ids.forEach((id, i) => {
      const had = me.kept.find((k) => k.story_id === id);
      if (had) had.kept_on = [had.kept_on, body.p_days[i]].sort()[0];
    });
    const more = body.p_ids.map((story_id, i) => ({ story_id, kept_on: body.p_days[i] }));
    me.kept = [...more.filter((k) => stories.some((s) => s.id === k.story_id) && !me.kept.some((o) => o.story_id === k.story_id)), ...me.kept];
  } else if (name === "kept_stories") {
    if (req.method !== "DELETE") return answer(200, me.kept);
    const gone = query.get("story_id").slice(4, -1).split(",").map(Number);
    me.kept = me.kept.filter((k) => !gone.includes(k.story_id));
  } else if (name === "rpc/merge_acorns") me.acorns = [...new Set([...me.acorns, ...body.p_days])];
  else if (name === "found_acorns") return answer(200, me.acorns.map((day) => ({ day })));
  else if (name === "passport_stamps") return answer(200, me.stamps);
  else if (name === "rpc/delete_my_account") people.delete(me.email);
  else if (name === "follows" && req.method === "DELETE") {
    const gone = query.get("story_id").slice(4, -1).split(",").map(Number);
    me.follows = me.follows.filter((id) => !gone.includes(id));
  } else if (name === "profiles" && req.method === "PATCH") Object.assign(me.profile, body);
  else if (name === "profiles") return answer(200, [me.profile]);
  else return answer(200, (name === "follows" ? me.follows : me.seen).map((story_id) => ({ story_id })));
  return answer(204);
}

createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://localhost");
  res.setHeader("access-control-allow-origin", "*");
  if (req.method === "OPTIONS") {
    const headers = req.headers["access-control-request-headers"] ?? "";
    res.writeHead(204, { "access-control-allow-headers": headers, "access-control-allow-methods": "GET,POST,PATCH,DELETE" }).end();
    return;
  }
  if (pathname !== "/rest/v1/stories" && (await accounts(req, res, pathname, searchParams))) return;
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
  // Most of these stories have no text, and show all the same. Only one marked as waiting doesn't.
  if (searchParams.get("context") === "not.is.null") rows = rows.filter((s) => !s.waiting);
  const any = searchParams.get("or"); // (region.in.(asia),country.in.(KE,IE))
  if (any) {
    const parts = [...any.matchAll(/(\w+)\.in\.\(([^)]*)\)/g)].map(([, field, list]) => [field, list.split(",")]);
    rows = rows.filter((s) => parts.some(([field, wanted]) => wanted.includes(String(s[field]))));
  }
  rows = [...rows].sort((a, b) => b.last_update_at.localeCompare(a.last_update_at));
  res.writeHead(200, { "content-type": "application/json" });
  const from = Number(searchParams.get("offset") ?? 0);
  res.end(JSON.stringify(rows.slice(from, from + Number(searchParams.get("limit") ?? 1000))));
}).listen(Number(port));
