# DraftCoach

**Fearless Draft organizer & scouting workbench for League of Legends coaches.**

Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — **Category 2 (LoL): Macro Scouting & Draft Management System**, following the *Modular Draft Organizer (Fearless Draft ready)* blueprint.

> Live app: **https://lsm571551.github.io/cloud9-draft-coach/** (no install, no account)
> Demo video: see `demo/DEMO_SCRIPT.md` (3-minute script and shot list)
> `demo/legacy-prototype-demo.mp4` is the earlier 3-field prototype from 2026-12-13, kept for
> history; the current app is the one described here.

DraftCoach replaces the pre-match spreadsheet. It runs a real best-of-3 / best-of-5
draft with **Fearless Draft rules enforced by an engine, not by memory** — champions
played in Game 1 cannot come back in Game 3 — and, next to the draft board, shows what
the opponent actually does: their signature picks, their ban priorities, what they leave
open, and how their champion pool changes once Fearless has eaten it.

Three things make it different from a draft simulator:

1. **The pool is a series object.** The engine tracks 10 bans + 10 picks per game, the
   exact pro order (verified against 1,736 GRID drafts), and removes every champion
   played in an earlier game from the next game's pool — up to 40 champions in a Bo5.
2. **Scouting is measured, with sample sizes.** Every tendency comes from real 2025–2026
   LCK / LEC / LCS / LTA drafts and is shown as "17 of 140 games · 2.6× league average ·
   high confidence". No hand-waving.
3. **The win-rate bar is honest about what it is.** A small logistic model, fitted on
   real drafts, validated on a season it never saw (hold-out AUC 0.57), explained
   feature by feature, and deliberately **draft-only** — roster strength is excluded so
   the number measures the picks, not the players.

---

## What a coach can do with it

| Task | Where |
| --- | --- |
| Run a Bo3/Bo5 draft with Fearless rules, timer, undo/redo | the draft board |
| See the opponent's pick/ban tendencies before banning | **Scouting** tab |
| Find out which of their comfort picks Fearless removes by Game 3 | Scouting → *Fearless shift* |
| Get ban targets backed by their pick rate and first-pick habit | **Coach** tab during a ban |
| Get pick recommendations with the win-probability delta | Coach tab during a pick |
| Understand why the bar moved | win-rate card → *advantages / deficits* |
| Judge how much to trust the model | **Model** tab (hold-out metrics + calibration) |
| Save a series, share it with another coach, export JSON | Share / Load / Export |
| Record a demo without improvising | **▶ Demo** (scripted Fearless Bo3: 64% → 56% → 51%, C9 win 2-1) |

## Run it

```bash
git clone https://github.com/lsm571551/cloud9-draft-coach.git
cd cloud9-draft-coach
python3 -m http.server 8080      # or: npm run serve
# open http://localhost:8080
```

There is no build step and no runtime dependency: the page loads ES modules directly.
`npm test` runs the test suite with Node's built-in runner (Node 18+, no `npm install`).

## Tests

```bash
npm test
```

```
# tests 36
# pass 36
# fail 0
```

The suite covers the parts that must not be wrong:

- **Rules** (`tests/rules.test.js`): the 20-action order, 5 bans + 5 picks per side,
  duplicate rejection, Fearless locks, undo/redo, Bo3/Bo5 progression, the series
  stopping at the deciding game, JSON round-trips.
- **Analysis** (`tests/analysis.test.js`): composition aggregation, role assignment,
  feature symmetry, model explanations adding up to the logit, partial-draft shrinkage,
  scouting sample sizes and confidence, recommendation ordering, share-code round trip.
- **The demo script** (`tests/demo.test.js`): the scripted Bo3 replayed through the real
  engine — every champion resolves, every Fearless pick is legal, the series ends 2-1.

## How the scouting data was built

Official GRID League of Legends data (the hackathon starter set) was processed locally:
**745 series / 1,757 games** across LCK, LEC, LCS and LTA North/South in 2025–2026,
from which **1,736 complete drafts** were usable (10 picks + 10 bans, known winner).

The pipeline is reproducible and the raw data is **not** in this repository (the GRID
licence forbids redistribution):

```bash
python3 scripts/fetch_grid_data.py        # downloads GRID LoL series -> local/grid/
node scripts/export_training_features.mjs # local/grid/train-games.json -> features
python3 scripts/train_model.py            # -> data/model.json
python3 scripts/build_data.py             # -> src/data/*.js
```

What is committed is only the derived aggregates (`data/champion-stats.json`,
`data/team-tendencies.json`), the trained weights (`data/model.json`) and the model's
measured quality.

Findings that shaped the product (all measured on that dataset):

- Champion reuse across games in a series is 8 series out of 566 multi-game series —
  Fearless Draft is in force across all four leagues, so the organizer has to model it
  as a series-level rule rather than a per-game checkbox.
- 1,736 drafts, 10 picks + 10 bans, follow the same order; red always has the final pick.
- The most contested champions in the set: Varus (34% presence), Vi (31%), Azir (30%),
  Rumble (28%).
- Draft-only win prediction is a genuinely weak-signal problem (hold-out AUC 0.57). The
  app reports that instead of pretending a bar of 62% is knowledge.

## Project layout

```
index.html              single-page app shell
styles.css              dark esports theme, responsive
src/core/               rules, series, composition, win-rate model, scouting, sharing
src/data/               generated (champions, analytics, model)
scripts/                GRID pipeline, feature export, model training, data build
tests/                  node:test suites
data/                   curated champion profiles, derived GRID aggregates, model weights
docs/METHODOLOGY.md     approach, data, model, limits
docs/TOOLING.md         the JetBrains tools used and what each one did
docs/DATA.md            data sources, licences, attribution
demo/DEMO_SCRIPT.md     the 3-minute video: shot list, narration, timings
submission/DEVPOST.md   ready-to-paste Devpost submission text
```

## Built with JetBrains

The project is developed in **JetBrains WebStorm** with **JetBrains Air** and the
**Junie** coding agent (see `docs/TOOLING.md` for the concrete workflow, and
`.idea/` + `.junie/guidelines.md` in this repository as supporting evidence).
`docs/TOOLING.md` also records what Junie changed versus what was written by hand, so
the claim is checkable.

## Licence & attribution

MIT (see `LICENSE`).

- Champion names, images and stats: Riot Games Data Dragon, used under Riot's
  fan-project policy. DraftCoach is not endorsed by Riot Games.
- Scouting aggregates and the win-rate model: derived from official esports data by
  GRID, used only for this hackathon project; raw event data is not redistributed.
- No affiliation with Cloud9 or JetBrains; this is a hackathon entry.
