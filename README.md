# Goody

Hopeful news from around the world, followed to the end.

**[Open the app](https://goody-news.vercel.app)** · [45 second walkthrough, with sound](docs/media/walkthrough.mp4) · [Model report](docs/model-report.md) · [Story tracking report](docs/story-tracking-report.md)

![Goody on a phone: the stories, a followed story, the treehouse, a letter from the jar and the passport](docs/media/screens.jpg)

![Goody on a laptop: the stories in columns, a list beside the open story, the treehouse with a month open, and the passport](docs/media/laptop.jpg)

Most news apps show the worst thing that happened today and never say how it turned out. Goody does the opposite: it finds good news, and follows each story until it is finished.

- **Follow a story** and see what happens next, with a notification when something really changes. You see how many others follow it too.
- **Treehouse:** stories you want to keep become keepsakes in a little house for each month.
- **Jar:** write down good things that happened to you, as letters to open again one day.
- **Passport:** read a story from a new country and collect its stamp.

It works without an account, on phones, tablets and laptops, and can be installed on a phone. Signing in with Google brings everything along to other devices.

## How it works

```
GDELT news files        Python on GitHub Actions            Postgres on Supabase         Next.js on Vercel
(every 15 minutes)  →   filter → score → group → check  →   stories, accounts, rules  →  installable web app
```

- **Pipeline** (`pipeline/`): reads the newest [GDELT](https://www.gdeltproject.org/) files, filters for likely good news, scores each article with a custom-trained classifier, groups articles into stories with sentence embeddings, and proposes updates. An automated reviewer decides which proposals are real developments, and followers get a web push notification.
- **Database** (`supabase/`): the schema as migrations. Row level security decides who can read what, so the browser can talk to it directly.
- **Web app** (`web/`): pages made ahead of time and refreshed every 5 minutes, a strict content security policy, and a feed that learns what a reader likes on their own device.
- **Monitoring:** a database cron job starts the pipeline, and an outside monitor calls a health function every hour. It sends an email when no file has been processed for 2 hours.

## Results

All figures come from weeks of news that were not used to train or tune anything, with articles labeled without knowing which method picked them. The two simple rules were measured in the first version's test.

| Question | Answer |
|---|---|
| Is what readers see really good news? | 112 of 112 labeled articles the live model picked (90% interval 98–100%), and 77% were warm or moving |
| How do simple rules compare? | A keyword list: 9% good news. GDELT's own tone score: 4%. |
| What does that cost? | Most good news is left out on purpose. The live filter finds about 4% of it, which is still more than enough stories a day. |
| Do articles land in the right story? | 89% of joins are right, up from 51% with the first rule |

How the samples were drawn, the baselines, the errors and what still goes wrong are in the [model report](docs/model-report.md) and the [story tracking report](docs/story-tracking-report.md).

## Counting visitors without tracking them

Goody has no analytics service and gives nobody an id. A browser remembers when it was first and last here, and once a day it says only how many days ago that was. The database adds one to a counter. From those counters alone one SQL function works out daily, weekly and monthly visitors and how many people came back, exactly and without counting anyone twice: see [the migration](supabase/migrations/20261224000000_site_numbers.sql) and [its tests](web/tests/db/numbers.test.ts), which compare it with counting made-up people one by one.

## Repository layout

```
web/         Next.js app (TypeScript)
pipeline/    Python news pipeline and models
data/        labeled data and the demo snapshot
supabase/    database migrations and seed data
docs/        write-ups: assumption checks, model report, story tracking report
```

## Development

Requirements: Node.js 24 (or 22+ with npm 11), Python 3.11+.

```bash
# Web app
cd web
npm install
npm run dev          # http://localhost:3000
npm test             # unit tests and database (schema and row level security) tests
npm run test:e2e     # end-to-end tests (Playwright)

# Pipeline
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/pytest

# Run the pipeline once on the newest GDELT files (needs SUPABASE_URL and SUPABASE_SECRET_KEY in .env)
.venv/bin/python -m pipeline.jobs.run --max-files 4
.venv/bin/python -m pipeline.jobs.run --dry-run   # score only, write nothing
.venv/bin/python -m pipeline.jobs.daily           # quiet stories, cleanup, health summary
.venv/bin/python -m pipeline.jobs.review_queue list   # proposed story updates waiting for review
.venv/bin/python -m pipeline.jobs.review_queue groups # new one-article stories to check for grouping
.venv/bin/python -m pipeline.jobs.make_admin      # let an account open the numbers page (/numbers)
```

The live jobs install the exact versions in `requirements.txt`, checked by their hashes. Its first lines say how to renew it.

The database tests run every migration in an in-memory Postgres ([PGlite](https://pglite.dev) with pgvector), so they need neither Docker nor a live Supabase project.

Secrets never go in the repository. Copy `.env.example` to `.env` (pipeline) and `web/.env.example` to `web/.env.local` (web app).

## Data and credits

News metadata comes from the [GDELT Project](https://www.gdeltproject.org/). The app shows headlines, at most one sentence of each preview description, and links, and credits every outlet.

Country codes are mapped from GDELT's FIPS codes using [GeoNames](https://www.geonames.org/) country data ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Embeddings use the [BGE models](https://huggingface.co/BAAI/bge-base-en-v1.5) from BAAI (MIT).

## License

All rights reserved, see [LICENSE](LICENSE): you are welcome to read the code, but please ask before using any of it. Third-party data and assets keep their own licenses, listed in [docs/assumption-checks.md](docs/assumption-checks.md).
