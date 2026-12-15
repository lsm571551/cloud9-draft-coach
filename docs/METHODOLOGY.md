# Methodology

*How DraftCoach turns a coach's pre-match problem into a working tool, what data it uses, what it measures, and where it stops.*

## 1. The problem, stated the way a coach states it

A League of Legends coach preparing a series has three jobs before the game starts:

1. Know what the opponent actually does — their pick/ban patterns, their comfort picks,
   what they ban, what they let through.
2. Organise the draft itself, under **Fearless Draft**, where every champion played in
   Game 1 is gone for the rest of the series.
3. Have an opinion about whether the draft they just built is good, that is not just
   vibes.

Today that lives in spreadsheets, notes apps and memory. The spreadsheet breaks hardest
at job 2: Fearless makes the champion pool a *series-level* object that changes per game,
and a spreadsheet has no way to enforce that. The consequence is real — a coach can
mis-remember a Game 1 pick, prep a Game 3 plan that includes a champion that is already
gone, or ban a champion the opponent has not touched in 20 games.

DraftCoach is built so each of those three jobs is a first-class feature, and so the
answer to "how sure are you" is visible on screen.

## 2. Design decisions and why

**Rules are a model, not a checklist.** The draft order and Fearless rule live in
`src/core/draft-order.js` and `src/core/series.js`. A `Series` owns games, the score, and
the Fearless pool; a `Draft` owns one game's 20 actions. Illegal actions throw typed
errors (`already_used`, `fearless_locked`, `out_of_order`, `series_decided`) that the UI
shows verbatim. This is the part that must never be wrong, so it is the part with the
densest tests.

**The order was verified against the data, not from memory.** Before writing the
sequence, the 1,736 GRID drafts were checked: slot 1 is a blue ban in 1,738 of 1,744
observed drafts, slot 7 is blue's first pick, slot 17 is red's first re-pick, slot 20 is
red's last pick. The engine encodes that measured order.

**Scouting is shown with its evidence.** Every tendency is a count over a stated sample:
"Orianna — 5 of 57 games, 5× first pick, medium confidence". Rates are shrunk toward the
league baseline with a Beta prior of k = 6 games (`smoothedRate`), so a champion picked
twice does not appear as a 100% tendency. Confidence bands are explicit: high ≥ 60 games,
medium ≥ 25, low below that. A coach can therefore tell the difference between "they
always do this" and "they did this twice".

**Fearless is analysed, not just enforced.** `fearlessShift()` compares a team's Game 1
picks with their Game 3+ picks. On the shipped data, Team Liquid Alienware's Orianna, Sion
and Ryze each appear 5 times in Game 1 and once in Game 3+, while Viktor goes from 1 to 5.
That is the exact question the Cloud9 brief asks — "how does the opponent's draft strategy
shift in a Fearless Game 3, 4 or 5?" — answered from their own games.

**The win-rate model is small, transparent, and honest about its ceiling.** See §4.

## 3. Data

**Source.** The official GRID League of Legends data set provided for this hackathon
(`cloud9esports/stl-hackathon-2026-grid-starter`): event-level JSON-Lines per series for
LCK, LEC, LCS and LTA North/South, 2025–2026.

**What was used.** 745 series → 1,757 games → **1,736 usable drafts** (10 picks, 10 bans,
known winner, resolvable champion names).

**What the pipeline extracts.** Per game: the ordered 20 draft actions (sequence number,
ban/pick, team, champion), the sides, the winner. Per series: format, teams, event, date.

**What is committed, and what is not.** The GRID licence allows use for the hackathon
project and forbids redistribution, so **no raw event data is in this repository** —
`local/` is git-ignored and `scripts/fetch_grid_data.py` reproduces it. What is committed
is the set of *derived aggregates* the app needs at runtime:

- `data/champion-stats.json` — per champion picks/bans/wins, presence, first-pick rate,
  average pick order, per season.
- `data/team-tendencies.json` — per team: games, series, record, side splits, pick counts,
  ban counts, bans against, first picks, and the same counts split by game 1 / game 2 /
  game 3+ (this is what powers the Fearless shift).
- `data/model.json` — trained weights plus the measured metrics and calibration table.

**Findings that changed the product**

| Finding | Consequence |
| --- | --- |
| 8 of 566 multi-game series contained a champion used in more than one game | Fearless is in force across all four leagues → modelled as a series rule, on by default |
| Blue wins 51.8% of 1,736 drafts (887–831) | No large side bias to correct for; side is left to the intercept |
| Red always has the final pick (slot 20) | The pick slot is visible in the UI; the model estimates its value rather than assuming it |
| Champion reuse is nearly zero, so Game 5 can lose 40 champions | The app shows pool shrinkage per game and searches only what is left |
| Draft-only prediction is weak signal | Metrics are reported, not hidden (§4) |

## 4. The win-rate model

**Features** (all blue − red, from `src/core/composition.js`):

- `strength` — mean champion strength prior. Each champion's prior is its in-sample
  win rate with empirical-Bayes smoothing (prior strength 20 games), converted to a logit.
- `strengthTop`, `strengthFloor` — star power and weakest link.
- `top`, `jungle`, `mid`, `bot`, `support` — lane strength. Picks are assigned to roles
  greedily (single-role champions first), a documented heuristic, not a claim about the
  real lane assignments.
- `cc`, `frontline`, `engage`, `peel`, `mobility`, `early`, `late` — team averages of the
  curated 0–3 champion profile, divided by 3.
- `melee`, `range`, `purity` — comp shape: melee share, average attack range, and damage
  purity (how one-dimensional the damage mix is).

The curated per-champion profile (`data/profiles.json`) is a coaching heuristic written
for this project — 9 numbers per champion — and is labelled as such in the file itself.

**Model.** L2-regularised logistic regression (λ = 5), fitted with L-BFGS-B. Composition
attributes that are unambiguously good (CC, frontline, engage, peel, mobility, early,
late, range) are constrained to non-negative coefficients: a coach-facing tool must never
claim that more frontline is worse. Champion-strength and comp-shape features are free.

**Leakage control.** Every champion-strength feature uses leave-one-out priors: the game
being predicted is removed from that champion's counts. Deployed priors use the full data.

**Validation.** Chronological split — fit on the 2025 season (1,284 games), report on the
unseen 2026 season (452 games):

| Metric | Hold-out 2026 | Train 2025 | 5-fold CV (all) |
| --- | --- | --- | --- |
| AUC | 0.568 | 0.616 | 0.584 |
| Accuracy | 53.5% | 60.4% | 55.9% |
| Log loss | 0.6887 | 0.6736 | 0.6848 |
| Baseline log loss (51.1% base rate) | 0.6929 | 0.6923 | — |
| Brier | 0.2477 | 0.2402 | 0.2457 |

Calibration on the hold-out season: predicted 36.7% → actual 36.1% (36 games);
predicted 50.8% → actual 50.2% (309); predicted 65.1% → actual 58.9% (107).

**What this means, plainly.** The model beats a coin flip (AUC 0.57) and is calibrated in
the middle of the distribution, where almost every draft lands. It is *not* a strong
predictor, and it does not claim to be: beating a 4–6% log-loss improvement on
draft-only features in professional play is hard because drafts are usually close and
players decide games. The app shows these numbers in its Model tab rather than hiding
them.

**Deliberate exclusion: roster strength.** Team quality is the single strongest predictor
of a pro game, and including it would inflate the metric while making the bar useless for
its purpose — the bar is supposed to say what the *draft* is worth. Team strength belongs
in a separate rating; mixing them would answer a different question than the one the coach
is asking at pick 14.

**Confidence display.** A draft is only partly built for most of its life. The bar shrinks
toward 50% early (`0.12 + 0.88 × coverage`) and the UI labels confidence from very low to
high, so the number does not look more certain than the information behind it.

## 5. Recommendations

`src/core/recommend.js` combines three signals, and every candidate shows its own numbers:

1. **Model impact** — Δ win probability if the champion is taken (`pickImpact`).
2. **Opponent fit** — for bans, how often the opponent drafts it, how often they first-pick
   it, and how rarely their opponents ban it (`denialScore`).
3. **Role need** — whether the picking side still lacks that role.

Each recommendation carries the sentence that produced it ("+2.4 pts win probability ·
denies their most-picked champion in 23 of 140 games · fills missing jungle"), so a coach
can disagree with the tool using the same evidence the tool used.

## 6. Limits and next steps

- Lane assignment is heuristic. Real role data for the GRID games (who played which
  champion in which position) would sharpen the lane-strength features materially.
- The curated champion profiles are judgement, not Riot balance data; they are versioned
  per patch in `data/profiles.json` but were written once.
- Only 4 leagues and 2 seasons; the priors should be re-fit per split as the meta moves.
- Fearless detection is inferred from the absence of champion reuse; a league that ran a
  non-Fearless split would need explicit tagging.
- Next features that would most likely move AUC: per-player champion pools, patch-level
  champion strength (win rate delta per patch), and lane-matchup interaction terms.
