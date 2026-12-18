# Goody (working name)

Follow hopeful news from around the world until it resolves, and keep a souvenir of every story you saw through in your own little house.

**Status:** news pipeline, good-news model and story tracking built ([model report](docs/model-report.md), [story tracking report](docs/story-tracking-report.md)); the app comes next.

## How it works

```
GDELT (every 15 min) → Python pipeline on GitHub Actions → Supabase (Postgres + pgvector) → Next.js web app (installable PWA)
```

- **Pipeline** (`pipeline/`): fetches GDELT news files, filters for likely good news, scores articles with a custom-trained classifier, groups them into stories with embeddings, detects meaningful updates and sends web push notifications.
- **Database** (`supabase/`): schema and row level security as migrations.
- **Web app** (`web/`): Discover, story pages, Following, the 2D house, the passport and an admin page.

## Repository layout

```
web/         Next.js app (TypeScript)
pipeline/    Python news pipeline and models
data/        labeled data and the demo snapshot
supabase/    database migrations and seed data
docs/        write-ups: assumption checks, model report, architecture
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
```

A database cron job starts the pipeline on GitHub Actions every 15 minutes. An outside monitor calls the `pipeline_health` database function every hour; it returns HTTP 503, and the monitor sends an email, when no file has been processed for 2 hours.

The database tests run every migration in an in-memory Postgres ([PGlite](https://pglite.dev) with pgvector), so they need neither Docker nor a live Supabase project.

Secrets never go in the repository. Copy `.env.example` to `.env` (pipeline) and `web/.env.example` to `web/.env.local` (web app).

## The good-news model

A two-stage filter: a cheap rule on GDELT's tone and themes, then a calibrated logistic regression on sentence embeddings of each headline and preview description. Measured blind on a held-out week, 86% of the articles it flags are good news, against 9% for a keyword list and 4% for GDELT tone alone. Recall is deliberately low (about 1 in 6), which still leaves around 250 good articles a day. Articles are grouped into stories by their similarity to each story's first article, with a location and organization guard, and follow-ups are checked for real new developments. The sampling design, baselines, errors and limits are in [docs/model-report.md](docs/model-report.md) and [docs/story-tracking-report.md](docs/story-tracking-report.md).

## Data and credits

News metadata comes from the [GDELT Project](https://www.gdeltproject.org/). The app shows headlines, short preview descriptions and links only, and credits every outlet.

Country codes are mapped from GDELT's FIPS codes using [GeoNames](https://www.geonames.org/) country data ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Embeddings use the [BGE models](https://huggingface.co/BAAI/bge-base-en-v1.5) from BAAI (MIT).

## License

Code: [MIT](LICENSE). Data and assets keep their own licenses, listed in [docs/assumption-checks.md](docs/assumption-checks.md).
