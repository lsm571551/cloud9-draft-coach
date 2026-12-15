# Data sources, licences and attribution

## GRID esports data

- **What**: event-level League of Legends match data for LCK, LEC, LCS and LTA
  North/South, 2025–2026, published by GRID for the Sky's The Limit 2026 hackathon
  (`https://github.com/cloud9esports/stl-hackathon-2026-grid-starter`).
- **Used for**: draft order verification, champion pick/ban aggregates, per-team
  tendencies, and the training set for the win-rate model.
- **Licence**: proprietary, licensed to participants **for building their hackathon
  project only**. No redistribution, no commercial use.
- **What this means in practice**: raw GRID event files are **not** in this repository.
  `local/` is git-ignored, and `scripts/fetch_grid_data.py` re-downloads them for anyone
  with access. What is committed is derived aggregate statistics (counts of picks, bans,
  wins per champion and per team, split by game number) plus model coefficients and
  metrics. If a rights holder considers even those aggregates a redistribution, they can be
  regenerated from source in a few minutes and removed from the repo without touching the
  application code.

## Riot Games — Data Dragon

- **What**: champion names, ids, tags, attack range (`data/ddragon-champions.json`,
  cached at patch 16.24.1) and champion portraits loaded from
  `https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/<id>.png`.
- **Licence**: Riot's developer/fan-project terms. DraftCoach is a free, non-commercial
  hackathon project, is not endorsed by Riot Games, and does not use Riot logos or
  in-game assets other than champion portraits served by Riot's own CDN.

## Curated data written for this project

- `data/profiles.json` — nine coaching heuristics per champion (crowd control, engage,
  peel, frontline, mobility, early power, late scaling, damage type, roles). This is
  judgement, not Riot balance data, and the file says so in its own header.
- `src/ui/demo.js` — the hand-written demo drafts. Not GRID data; they are the script for
  the video.

## Model artefacts

- `data/model.json` — logistic-regression coefficients, standardisation parameters,
  hold-out metrics and calibration table, produced by `scripts/train_model.py`.

## Attribution in the app

The footer of the app states the data sources and that no affiliation with Cloud9 or
JetBrains is implied. The Model tab states that the model is fitted on GRID data and
reports its measured quality.
