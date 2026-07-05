# Foody

Your food planner, architect and motivator.

Foody is a mobile-first web app for photo-based food logging: snap a photo of a
meal, Claude's vision identifies the items and estimates portions and macros,
you correct anything that looks off, and it logs against your daily targets.
Around that core loop it layers onboarding-based targets, meal planning,
progress trends, streaks, and a weekly coach review.

## Features

1. **Onboarding** — goals (lose / maintain / gain / build muscle), activity
   level, stats and dietary restrictions. Daily calorie target via
   Mifflin-St Jeor BMR × activity multiplier ± goal adjustment; macros from
   protein-per-kg, 25%-of-kcal fat, remainder carbs.
2. **Photo-based logging** — upload or capture a meal photo; Claude vision
   identifies items and estimates portion sizes using visible scale references
   (plate/cutlery), returning per-item grams, calories and macros as structured
   JSON. The estimate is fully editable before logging — changing grams
   rescales that item's macros proportionally.
3. **Daily tracking** — running calories-remaining hero number, macro progress
   bars, streak counter, and today's meal list on the dashboard.
4. **Meal planning** — "what should I eat next?" suggestions sized to the
   remaining calories/macros of the day (respecting dietary restrictions), and
   a generated 7-day plan with recipes; planned meals can be logged in one tap.
5. **Motivation layer** — logging streaks, trend charts (daily calories vs.
   target, weight over time), and an encouraging, never guilt-driven tone in
   reviews.
6. **Feedback loop** — a weekly review comparing plan vs. actual with wins,
   opportunities, and a recommended target adjustment you can apply in one tap
   (only recommended when the data clearly supports it).

## Stack

- **Server** — Node + Express + SQLite (`better-sqlite3`); Claude API
  (`@anthropic-ai/sdk`, model `claude-opus-4-8`) with structured JSON outputs
  for vision analysis, meal planning and weekly reviews.
- **Web** — React + Vite, no UI framework; hand-rolled SVG trend charts.

## Running it

```bash
npm install

# 1) With real AI: export your key first
export ANTHROPIC_API_KEY=sk-ant-...
# (without a key the server runs in mock mode — everything works with canned AI responses)

# Development (server on :3001, Vite dev server on :5173 with /api proxy)
npm run dev

# Production (build web, serve everything from the server on :3001)
npm run build
npm start
```

Data lives in `server/data/` (SQLite DB + uploaded photos), which is
git-ignored. See `.env.example` for configuration.

## API overview

| Endpoint | Purpose |
|---|---|
| `GET/PUT /api/profile` | Onboarding profile + computed daily targets |
| `POST /api/meals/analyze` | Photo → structured item/portion/macro estimate |
| `POST/GET/PUT/DELETE /api/meals` | Log, list, edit, delete meals |
| `GET /api/dashboard` | Today's totals, remaining, streak, meals |
| `POST /api/plan/suggest` | Meal suggestions for the remaining budget |
| `POST /api/plan/week`, `GET /api/plan` | Generate / fetch the 7-day plan |
| `POST /api/plan/:id/log` | Log a planned meal as eaten |
| `POST /api/weights`, `GET /api/trends` | Weigh-ins and trend series |
| `GET /api/review/weekly` | Weekly review (cached per week; `?refresh=1`) |
| `POST /api/review/apply-adjustment` | Apply the review's target adjustment |
