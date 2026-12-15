# Devpost submission — ready-to-paste

**Project name:** DraftCoach
**Tagline:** Fearless Draft organizer & scouting workbench for League of Legends coaches
**Category:** Category 2 (LoL) — Macro Scouting & Draft Management System
**Built with:** JetBrains WebStorm, JetBrains Air, Junie (AI coding agent), JavaScript (ES modules), Python, Node.js, GRID esports data, Riot Data Dragon

**Links**
- Live app: https://lsm571551.github.io/cloud9-draft-coach/
- Code: https://github.com/lsm571551/cloud9-draft-coach
- Demo video: *[paste the YouTube URL here]*
- Bonus — Best AI-Powered Workflow Story: *[paste the URL of the case study or the short video; `docs/TOOLING.md` can be published as a gist/blog post as-is]*

---

## Inspiration

Coaches prepare a series the same way they did five years ago: a spreadsheet, a notes app
and memory. Fearless Draft broke that. A champion played in Game 1 cannot come back in Game
3, and a Game 5 can lose forty champions — which means the thing a coach most needs to plan
is the one thing a spreadsheet cannot represent: a champion pool that shrinks by game.

We wanted to build the tool we would want courtside: it should hold the rules so the coach
does not have to, and it should tell the coach what the *opponent* actually does — with the
numbers behind it, not a vibe.

## What it does

**Runs a real series.** A full 20-action pro draft (10 bans, 10 picks, verified against
1,736 professional drafts), best-of-1/3/5, with Fearless Draft enforced across games. In
Game 3, twenty champions are already out; in Game 5, forty. The board greys them out, the
engine refuses an illegal pick with a reason, and undo/redo means a misclick costs a second,
not a draft.

**Scouts the opponent — with sample sizes.** From 745 series / 1,757 games of 2025–2026 LCK,
LEC, LCS and LTA data, DraftCoach builds a scouting card per team:

- signature picks (picked far more than the league rate, with the league multiplier),
- ban priorities, and what they leave open,
- side preference and first-pick habits,
- and the Fearless question: which comfort picks disappear in Game 3+.

Every line carries its evidence — "6 of 57 games · 4.8× league average · medium confidence".
Rates are shrunk toward the league baseline, so two picks never look like a tendency.

**Recommends, and shows its work.** During a ban it ranks deny targets by how often the
opponent drafts them, first-picks them, and how rarely their opponents ban them. During a
pick it ranks by the change in win probability, with the reason attached ("+2.1 pts ·
denies their most-picked champion · fills missing jungle").

**Puts a number on the draft.** A live win-rate bar with a feature-level explanation
("blue advantage in top-lane strength, ≈3 pts"). The model is a small logistic regression
over composition features, fitted on real drafts, validated on a season it never saw
(hold-out AUC 0.568), with the metrics and a calibration table in a Model tab. It is
draft-only by design — roster strength is excluded so the bar measures the picks, not the
players.

**Fits a coaching workflow.** Per-game notes, series save, share code, JSON export, a
30-second pick timer, and a scripted demo mode for recording.

## How we built it

- **Rules first, against data.** Before writing the draft engine we checked the actual GRID
  drafts: the 20-action order, who picks first, who picks last (red, always). The engine
  encodes the measured order, and the test suite pins it.
- **One source of truth for features.** The composition features live in
  `src/core/composition.js` and are used by both the browser and the training export, so the
  bar and the model can never disagree about what they are describing.
- **A data pipeline, not a data dump.** `scripts/fetch_grid_data.py` streams the GRID zstd
  event files and reduces 1,736 drafts; `scripts/export_training_features.mjs` computes
  leave-one-out features; `scripts/train_model.py` fits and validates; `scripts/build_data.py`
  generates the app's data modules. Raw GRID data never enters the repository (licence), only
  derived aggregates.
- **Constraint over cleverness in the model.** Composition attributes that are obviously
  good (CC, frontline, engage, peel, mobility, early, late, range) are constrained to
  non-negative coefficients — a coach-facing tool must never say "more frontline is worse".
  With ~1.7k games, an 18-feature model is already at the data's limit.
- **Static, dependency-free app.** ES modules, no build step, no backend, no account. It
  runs from GitHub Pages and works on a tournament laptop with a flaky connection (portraits
  fall back to initials).

## Challenges

- **Fearless is a series rule, not a toggle.** Getting the pool right means modelling the
  series as the owner of games — including "you cannot start Game 2 until Game 1 has a
  winner" and "the series stops at 2 wins in a Bo3".
- **Weak signal, honestly reported.** Draft-only win prediction tops out around AUC
  0.57–0.58 in this data. The temptation is to add roster strength and show a prettier
  number; we kept the bar about the draft and published the hold-out metrics instead.
- **Data hygiene.** GRID champion names vs Data Dragon ids, ban events arriving out of
  order, one draft in 1,744 with a duplicate event — all of it had to be handled before any
  number could be trusted. The Fearless check ("do champions repeat inside a series?") is
  what validated the extraction: 8 repeats in 566 series.
- **Making the UI readable for a coach mid-draft.** Numbers without context are noise, so
  every panel answers one question and shows the evidence next to the claim.

## Accomplishments we are proud of

- A Fearless engine that is tested as rules, not as a form: 33 tests over order, legality,
  series progression, undo/redo and snapshots.
- Scouting that answers the brief's own question — "how does the opponent's draft change in
  a Fearless Game 3?" — with their real numbers (e.g. Orianna 5 Game-1 picks → 1 in Game 3+).
- A win-rate bar that is calibrated in the range where drafts actually live (predicted 50.8%
  → actual 50.2% over 309 hold-out games) and explained feature by feature.
- A reproducible pipeline: anyone with GRID access can rebuild every number in the repo in
  three commands.

## What we learned

- Fearless changes the *shape* of preparation more than the picks: teams reach into
  different pools by Game 3, and the drop-off is visible per team and per champion.
- A small, constrained, explained model is more useful to a coach than a bigger opaque one —
  the explanation is the product.
- Most of the engineering value in an esports tool is in the boring parts: rules, data
  hygiene, and sample sizes.

## What's next

- Real role/player data from GRID to replace the heuristic lane assignment with actual
  lanes and player champion pools.
- Patch-aware champion strength (priors per patch, not per season) and per-split re-fitting.
- Scouting for a *series* rather than a team: opponent-specific ban plans across a Bo5 with
  the Fearless pool already accounted for.
- Export to a printable one-page "match sheet" for the coach's desk.

---

## Required text fields

### Text description (what it does + JetBrains tools)

DraftCoach is a browser-based Fearless Draft organizer and scouting workbench for League of
Legends coaches. It runs full best-of-3/best-of-5 drafts with the professional 20-action
order and enforces Fearless Draft across games (champions played in an earlier game are
unavailable later, up to 40 in a Game 5). Beside the board it shows an opponent scouting
card built from 1,757 professional games (LCK, LEC, LCS, LTA 2025–2026): signature picks,
ban priorities, what they leave open, side/first-pick habits, and how their champion pool
changes between Game 1 and Game 3+. It recommends picks and bans with the evidence attached,
and displays a live draft win-rate with a feature-level explanation and a held-out AUC of
0.568.

JetBrains tools: **WebStorm** was the development environment (running the static app on its
built-in server, running the `node:test` suites per file, inspections and refactors that
produced the single-source-of-truth feature module; project config committed in `.idea/`).
**JetBrains Air** was used to drive and review the AI agent's work in the IDE, and
**Junie**, the AI coding agent, scaffolded the rules engine and tests, wrote the streaming
GRID extraction pipeline (which cut a 370 MB parse from hours to 17 seconds), and produced
the first pass of the scouting analytics that was then corrected by hand (adding
Beta-smoothing and confidence bands after it reported 2-pick champions as 100% tendencies).
`.junie/guidelines.md` is committed and documents the constraints the agent worked under;
`docs/TOOLING.md` records exactly what the agent changed versus what was written by hand.

### Methodology write-up (short)

The tool is built around three measured facts from the GRID data: the draft order is
constant (verified on 1,736 drafts), Fearless Draft is in force across all four leagues
(champion reuse appears in only 8 of 566 multi-game series), and the champion pool
therefore shrinks by up to 40 champions in a Bo5. Rules are modelled as a series object
(`Series` owns games, score and the Fearless pool; `Draft` owns one game's legality and
undo/redo), with typed errors surfaced to the coach.

Scouting reduces the GRID event stream to per-team counts by champion, side and game number,
shrinks rates toward the league baseline with a Beta prior (k = 6), and labels each insight
with its sample size and a confidence band (high ≥ 60 games, medium ≥ 25). The Fearless
shift compares Game 1 with Game 3+ picks for the same team.

The win-rate model is an L2-regularised logistic regression over 18 composition and
lane-strength features, fitted on the 2025 season and validated on the unseen 2026 season
(hold-out AUC 0.568, log loss 0.6887 vs 0.6929 baseline; 5-fold CV AUC 0.584). Champion
strength features use leave-one-out priors so the model cannot see its own label; obviously
beneficial composition attributes are constrained to non-negative weights. Roster strength
is deliberately excluded so the number describes the draft, not the teams.

### Optional bonus — Best AI-Powered Workflow Story

`docs/TOOLING.md` in the repository is the case study: which JetBrains tool did what, how
Junie was constrained (`.junie/guidelines.md`), what it produced, and the two places its
output was wrong and had to be corrected by hand (the extraction speed-up versus the
unsmoothed tendency rates). It can be published as-is as a blog post or gist for the bonus
entry.

---

## Pre-submission checklist

- [ ] Live URL opens on a phone (it is responsive: the board stacks, the pool scrolls).
- [ ] Demo video is public on YouTube and under 3:00.
- [ ] Category selected: **Category 2 (LoL)**.
- [ ] Repository is public with `LICENSE` (MIT) at the root — done.
- [ ] `.idea/` and `.junie/` committed as supporting evidence — done.
- [ ] README lists install/run steps for a judge without Node — done (`python3 -m http.server`).
- [ ] Text description, methodology, tooling explanation pasted — above.
- [ ] Bonus entry link added (optional).
- [ ] `npm test` passes on a clean clone (33 tests).
