# Junie guidelines — DraftCoach

DraftCoach is a dependency-free static web app (ES modules) plus a small Python
data pipeline. Keep it that way: judges open the deployed page, and a reviewer
should be able to read every line.

## Commands

```bash
npm test                    # node --test tests/  (rules, model, scouting, data)
npm run serve               # python3 -m http.server 8080 -> http://localhost:8080
npm run build:data          # data/*.json -> src/data/*.js
npm run features            # local/grid/train-games.json -> local/grid/features.jsonl
npm run train               # local/grid/features.jsonl -> data/model.json
```

## Architecture

- `src/core/draft-order.js` — the 20-action pro draft sequence and Fearless lock helper.
- `src/core/draft.js` — one game: legality, undo/redo, snapshots.
- `src/core/series.js` — Bo1/Bo3/Bo5, Fearless pool per game, score, next-game rules.
- `src/core/composition.js` — champion profiles -> team features -> matchup features.
  **This is the single source of truth for features**: the training export uses it too,
  so never duplicate feature maths in Python.
- `src/core/winrate.js` — logistic model inference, explanations, pick impact.
- `src/core/tendency.js` — scouting: smoothed rates, sample sizes, Fearless shifts.
- `src/core/recommend.js` — pick/ban recommendations combining model + scouting + roles.
- `src/core/share.js` — base64url series codes.
- `src/data/*.js` — generated; never edit by hand (`scripts/build_data.py`).
- `scripts/` — data generation and model training.
- `tests/` — node:test suites; every core rule must have a test.

## Conventions

- ES modules only, no build step, no runtime dependency.
- British/plain English in UI copy; no marketing language, numbers instead of adjectives.
- Every scouting claim shown to a coach must carry its sample size and confidence.
- Champion identifiers are Data Dragon ids (`Kaisa`, `MonkeyKing`, `Nunu`), never display names.
- Do not add features that require a backend: this must run from GitHub Pages.
- GRID data is licensed for use during the hackathon only. Never commit anything under
  `local/`, and never commit raw GRID events; derived aggregates belong in `data/`.
