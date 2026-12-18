# Assumption checks

Checked on 2026-12-17 and 2026-12-18 (UTC) against live services and official documentation. Each item says what was assumed, what was found, and what changes as a result.

GDELT numbers come from a sample of 24 GKG files (one per hour across 2026-12-17) plus `HEAD` requests for every 15-minute GKG file in the 7 days before 2026-12-18 02:00 UTC. The sample files were deleted after the counts were taken.

---

## 1. GDELT 2.0 GKG 15-minute files

| Question | Finding |
|---|---|
| Where | `https://data.gdeltproject.org/gdeltv2/lastupdate.txt` lists the newest export, mentions and GKG files with size and MD5. Plain `http://` now redirects to `https://`, but `lastupdate.txt` still prints `http://` links, so the fetcher must rewrite them. |
| File size | GKG zip: median 3.7 MB, range 1.3-8.3 MB. About 385 MB of compressed GKG per day. |
| Volume | About 1,100 records per file (719-1,741 in the sample), so about 106,000 English-language articles a day. |
| Columns | 27 tab-separated columns in every record. The ones the pipeline needs: `GKGRECORDID` (0), `DATE` (1, `YYYYMMDDHHMMSS`), `SourceCommonName` (3, the outlet domain), `DocumentIdentifier` (4, the URL), `V2Themes` (8), `V2Locations` (10), `V2Organizations` (14), `V1.5Tone` (15: tone, positive, negative, polarity, ...), `TranslationInfo` (25), `Extras` (26). |
| Page titles | Yes: in the `Extras` XML as `<PAGE_TITLE>`, present in 99.8% of records (median 70 characters). Titles contain HTML entities (`&#x2013;`) and must be unescaped. |
| Language | There is no language column. GDELT publishes English articles and machine-translated articles as two separate streams (`lastupdate.txt` and `lastupdate-translation.txt`). `TranslationInfo` was empty in all 26,602 sampled English-stream records. So "keep English only" means "read only the English stream", with no per-article filtering. |
| Countries | 77% of records have at least one location. Country codes are **FIPS 10-4, not ISO** (`UK` United Kingdom, `AS` Australia, `CH` China, `GM` Germany, `SF` South Africa, `RP` Philippines). The pipeline needs a FIPS-to-ISO table; the database stores ISO alpha-2. |
| Duplicates | URLs were unique, but syndicated copies of one story with the same headline on many sites are common (local TV station networks, for example). Near-duplicate title removal is needed, as planned. |
| Reliability | Every GKG file older than about an hour was present for the full 7 days (670 of 672 slots; the 2 misses were the newest files at check time). But `lastupdate.txt` sometimes lists a GKG file that still returns 404 for a while, and one file that returned 404 was downloadable later. The fetcher must treat a 404 as "not yet", retry on later runs, and never skip a file because of it. |
| Timestamps | A file's name runs about 9-12 minutes ahead of when it is uploaded (a file named `...021500` appeared at 02:04 UTC). File names must come from `lastupdate.txt` and `masterfilelist.txt`, never from the clock. |
| Tone | Median tone is about 0. 18% of records have tone of 3 or more, 8% have 5 or more. High tone alone lets in celebrity news, shopping and promotions: one entertainment site alone produced 9% of all records. The stage 1 filter needs theme and outlet blocklists, and the model has real work to do. |

**Changes:** the pipeline reads only the English stream, rewrites links to https, follows the file lists instead of the clock, retries missing files, unescapes titles and converts FIPS country codes to ISO.

## 2. GDELT DOC API

- The API answers with "Please limit requests to one every 5 seconds" when throttled.
- In testing, every request was throttled, including the first request after several idle minutes. Third-party reports describe the same thing: limits by IP address that are hard to predict. GitHub Actions runners share IP addresses, so it would be worse there.
- GDELT's terms of use apply as for the files (item 7).

**Changes:** the pipeline does not depend on the DOC API. Backfill reads past GKG files listed in `masterfilelist.txt`, which go back to 2015. The DOC API is only for occasional manual checks.

## 3. Supabase free plan

| Item | Finding |
|---|---|
| Database | 500 MB per project, shared CPU, 500 MB RAM |
| File storage | 1 GB, 50 MB maximum upload |
| Monthly active users | 50,000 |
| Egress | 5 GB (plus 5 GB cached) |
| Projects | 2 active free projects |
| Realtime | 200 concurrent connections, 100 messages a second, 2 million messages a month |
| Pausing | After 7 days of low activity. A few database requests a day are enough to count as active. Paused projects can be restored for up to a year. |
| Anonymous sign-ins | Supported on the free plan. Anonymous users get the `authenticated` role with `is_anonymous = true`. Default limit 30 anonymous sign-ins per hour per IP. Supabase recommends a CAPTCHA (Cloudflare Turnstile has a free plan) because anonymous users take database space. Supabase does not delete anonymous users automatically. |
| Upgrading an anonymous user | Email: `updateUser({ email })`, then the user confirms through the link. Google: `linkIdentity({ provider: 'google' })`, which needs manual linking turned on. Never `signUp()`, which creates a second user and strands the anonymous data. |
| API keys | Supabase is deprecating the `anon` and `service_role` keys in early 2027. New projects should use the **publishable key** (`sb_publishable_...`, browser) and the **secret key** (`sb_secret_...`, server and pipeline only). |
| Default grants | Supabase gives `anon` and `authenticated` full rights on new tables in `public` by default and is moving to opt-in exposure. |
| pgvector | Documented; the free plan is not mentioned either way. To confirm when the project is created (`select * from pg_available_extensions where name = 'vector'`). |

**Changes:** environment variables use to the new key names. The migrations revoke Supabase's default grants and grant only what each role needs, so they are safe either way. Anonymous sign-ins and manual linking are on. CAPTCHA on anonymous sign-in and an anonymous-user cleanup job are planned.

**Database size estimate:** stage 1 candidates are about 2,000-9,000 a day (item 8 below). Stored with embeddings (`halfvec`, about 0.8 KB each) at roughly 2 KB per candidate, a few days of candidates take tens of MB, which the cleanup job removes. Good-news articles kept long-term without embeddings take roughly 1 KB each, so a few hundred a day stays well under 500 MB in the first year. This gets measured for real in phase 1.

## 4. Vercel Hobby plan

- The terms say Hobby is only for "personal or non-commercial use". "Commercial" is not defined. A free personal portfolio app with no ads, payments or business behind it fits the plain reading of "personal", but it isn't spelled out.
- Vercel may disable or remove Hobby deployments with or without notice, and pauses Hobby accounts that go over their limits. Demo mode and a keep-working README link matter for this reason.
- Monthly included: 100 GB data transfer, 1 million function invocations, 4 hours of active CPU, 1 million CDN requests, 5,000 image transformations. If a limit is exceeded, that feature can stay off for up to 30 days.
- Cron jobs on Hobby run at most once a day (not used: the pipeline runs on GitHub Actions).
- **Hobby projects can't connect to repositories owned by a GitHub organization.** The repository must live under the owner's personal GitHub account.

**Changes:** the repository lives under a personal account; Hobby removal is covered by demo mode.

## 5. GitHub Actions

| Item | Finding |
|---|---|
| Price | Standard GitHub-hosted runners are free for public repositories. No 2026 change affecting public repositories was found. |
| Schedules | Shortest interval 5 minutes. Scheduled runs "can be delayed during periods of high loads" and some queued runs may be dropped. Seen on 2026-12-18: with a 15-minute schedule, 1 scheduled run started in the first 10.5 hours, so a database cron job now starts the pipeline through `workflow_dispatch` and the schedule is a backup. |
| 60-day rule | Scheduled workflows in public repositories are turned off after 60 days without repository activity. GitHub's docs don't define "activity"; a commit is the common way to reset it. |
| Limits | 6 hours per job, 20 concurrent jobs on the free plan. Cache: 10 GB per repository, entries unused for 7 days are removed (the 15-minute runs keep the model cache warm). |
| Terms | GitHub's terms say Actions on GitHub-hosted runners should not be used for activity "unrelated to the production, testing, deployment, or publication of the software project", or in ways that burden GitHub disproportionately, giving "part of a serverless application" as an example. |

**What the terms mean here:** a scheduled data pipeline that acts as a project's own backend is a grey area. It is a common pattern for public data projects, but a strict reading of the terms puts a job that runs every 15 minutes closer to the "serverless application" example than to CI. GitHub can stop workflows it considers misuse. The pipeline is plain Python with no GitHub-specific code, so it can move to another host if needed; runs should stay short. Tracked as a project risk.

## 6. Web push on iPhone

- Web push works on iOS and iPadOS 16.4 and later, **only for web apps added to the Home Screen**. The web app manifest needs `display: standalone` (or `fullscreen`).
- The permission prompt must come from a direct user action, such as tapping a button. The app asks right after the first follow, which is a tap.
- Since iOS 26, every site added to the Home Screen opens as a web app by default (an "Open as Web App" switch that starts on), which makes the install step simpler.
- **Declarative Web Push** (introduced with iOS 18.4) lets a push message describe the notification itself (`"web_push": 8030` plus a `notification` object with `title` and `navigate`), so it shows even without service worker code. The service worker is still needed for offline caching and for other browsers. Worth using as the message format in phase 3.

## 7. Licenses

| Item | License | Conditions | Use |
|---|---|---|---|
| `BAAI/bge-small-en-v1.5` | MIT | none beyond the license notice | embedding model (384 dimensions) |
| `sentence-transformers/all-MiniLM-L6-v2` | Apache-2.0 | keep license and notice | alternative (384 dimensions) |
| Natural Earth | public domain | none | map data |
| `topojson/world-atlas` | ISC (package), Natural Earth data | none | world map TopoJSON; countries keyed by ISO 3166-1 **numeric** code, so the app needs a numeric-to-alpha-2 table. The repository is archived (stable, no updates). |
| `lipis/flag-icons` | MIT | keep license | SVG flags, both 4:3 and 1:1 |
| `HatScripts/circle-flags` | MIT | keep license | alternative, round flags only |
| GDELT | free for any use, commercial included | **any use must cite the GDELT Project and link to gdeltproject.org** | news metadata; in-app credit with link |
| `pywebpush` | MPL-2.0 | file-level copyleft, only matters if its files are modified | push sending |
| PGlite and its pgvector extension | Apache-2.0 | keep license | database tests |
| Kenney assets | CC0 | none | possible source for souvenir parts |
| Open Peeps | CC0 | none | not needed (souvenirs never show people) |
| OpenMoji | CC BY-SA 4.0 | **share-alike**: derived art must use the same license | avoid for souvenir parts |

**Changes:** the app and README show a GDELT citation and link, not just a mention. Flags: `flag-icons`. Map: `world-atlas` countries at 1:110m.

## 8. Good-news candidates per day

From the 24-file sample, scaled to a full day, with a rough first theme blocklist (conflict, crime, disaster, death and similar):

| Stage 1 rule | Candidates a day |
|---|---|
| tone ≥ 2, no blocked theme | about 11,600 |
| tone ≥ 3, no blocked theme | about 8,700 |
| tone ≥ 3, no blocked theme, at least one positive theme (health, environment, rescue, science, education and so on) | about 2,100 |

That is roughly 20-90 preview-description fetches per 15-minute run, which is manageable with polite per-outlet limits. A large share of high-tone records is entertainment, promotions and listicles, so the final rule will also block some outlets and themes. The thresholds are tuned in phase 1 against labeled data, so that few real good-news articles are dropped.
