# Good news app (working name)

Follow hopeful news from around the world until it resolves, and keep a souvenir of every story you saw through in your own little house.

**Status:** early setup.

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
```

The database tests run every migration in an in-memory Postgres ([PGlite](https://pglite.dev) with pgvector), so they need neither Docker nor a live Supabase project.

Secrets never go in the repository. Copy `.env.example` to `.env` (pipeline) and `web/.env.example` to `web/.env.local` (web app).

## Data and credits

News metadata comes from the [GDELT Project](https://www.gdeltproject.org/). The app shows headlines, short preview descriptions and links only, and credits every outlet.

## License

Code: [MIT](LICENSE). Data and assets keep their own licenses, listed in [docs/assumption-checks.md](docs/assumption-checks.md).
