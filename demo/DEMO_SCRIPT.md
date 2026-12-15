# Demo video — 3-minute script

**Target length: 2:50.** Public on YouTube. Record at 1440×900 or larger, browser at 100%
zoom, dark room, no notifications. The app has a **▶ Demo** button that plays a scripted
Fearless Bo3 by itself (520 ms per action), so the draft footage needs no improvisation —
record one clean take with the demo running and talk over it.

Live app: **https://lsm571551.github.io/cloud9-draft-coach/**

## Before recording

1. Open the live URL in a fresh tab (local storage is empty → a clean Game 1).
2. Set the window to about 1440×900 so the board, scouting tab and win-rate bar are all
   visible without scrolling.
3. Disable notifications; close other tabs.
4. Have this script on a second screen or phone.

## Shot list and narration

### 0:00–0:20 — The problem (screen: the draft board, empty)

> "Every League coach prepares a series the same way: a spreadsheet, a notes app and
> memory. And the part a spreadsheet cannot do is the part that decides a series —
> **Fearless Draft**. Every champion you played in Game 1 is gone in Game 3. In a Game 5,
> forty champions are off the board. DraftCoach* is a draft organizer that enforces that
> rule, and puts the opponent's real tendencies next to it."

*On screen: point at the 20-slot board, then at the "Fearless" switch.*

### 0:20–1:05 — Scouting before the first ban (screen: **Scouting** tab)

> "This is Team Liquid Alienware, Cloud9's opponent. 57 games from the LCS in this data
> set. Their signature picks: Lee Sin at nearly five times the league rate, Seraphine, Jarvan
> IV. They ban Varus 21 times — that is their read on the meta. And here is the Fearless
> part: Orianna, Sion and Ryze each show up five times in their Game 1s, and once in Game
> 3 and later. Their Game 1 comfort plan is exactly what Fearless takes away. That is a
> ban-list decision a coach can act on, with the sample size next to it."

*On screen: scroll the five scouting cards slowly: signature picks → ban priorities →
what they leave open → Fearless shift → side preference. Hover the "medium" confidence
tag.*

### 1:05–1:55 — Draft the series (screen: **Champions** tab, press **▶ Demo**)

> "Now the draft. This is the real pro order — three bans each, blue first pick, red with
> the last pick of the game, verified against 1,736 pro drafts. The demo plays C9's Game 1
> plan: first-pick Corki, take Alistar, Gnar and Skarner for the front line. Watch the
> win-rate bar: it starts at fifty with no picks — deliberately — and only moves as the
> comps take shape."

*On screen: let it run through Game 1. Point at a filled slot, then at the win-rate bar
and the three "advantages / deficits" lines under it.*

> "Every point on that bar is explained by the same features a coach names out loud:
> champion strength, lane strength, early power, range. The model is a small logistic
> regression fitted on real drafts — and it is honest: hold-out AUC 0.57. Draft-only
> prediction is weak signal, and the Model tab says so with the numbers."

### 1:55–2:35 — Fearless across games (screen: Game 2 → Game 3)

> "Game 1 goes to C9. Start Game 2 — and the pool has changed: ten champions are locked
> out, shown here in the Fearless pool. The board greys them out, and if a coach tries to
> pick one, the engine refuses with the reason. In Game 2, six ADCs go before the first
> pick. By Game 3, twenty champions are gone, and both teams are drafting from the deep
> pool — which is the moment the scouting card matters most."

*On screen: click **Start Game 2**, then show the greyed-out grid and the Fearless pool;
during Game 3, open **Coach** and show a recommendation with its reasons.*

### 2:35–2:50 — Close

> "Series saved, shareable as a code, exportable as JSON. It runs in the browser with no
> install, no account and no backend — built in WebStorm with JetBrains Air and Junie,
> with the data pipeline and this draft engine tested end to end. Draft smarter."

## Screen-recording checklist

- [ ] Start on the empty board, team names visible (Cloud9 Kia vs Team Liquid Alienware).
- [ ] Scouting tab: keep the opponent dropdown on Team Liquid Alienware.
- [ ] Demo runs to completion (≈32 seconds) without touching the mouse — if a step is
      missed, **■ Stop** and press **▶ Demo** again for a clean take.
- [ ] Show one deliberate illegal action: click a Fearless-locked champion and let the
      toast appear (0:10 of Game 2 is a good moment).
- [ ] Show the Model tab for ~8 seconds with the hold-out AUC and the calibration table.
- [ ] End on the series score 2–1.

## Narration numbers (all from the app / repo)

| Claim | Where it comes from |
| --- | --- |
| 1,736 pro drafts, 745 series | `data/champion-stats.json` meta |
| hold-out AUC 0.568, log loss 0.6887 | `data/model.json` → Model tab |
| TL 57 games, Lee Sin 6/57 ≈ 4.8× | Scouting tab |
| Orianna/Sion/Ryze 5 → 1 across Game 1 → Game 3+ | Scouting → Fearless shift |
| 20 champions locked by Game 3, 40 by Game 5 | the Fearless engine |

## Optional 30-second cut (for X / LinkedIn)

"Fearless Draft is the hardest thing to run on a spreadsheet: Game 5 can lose 40 champions.
DraftCoach enforces it, and shows the opponent's Game 1 comfort picks that Fearless will
take away — from 1,736 real pro drafts. Live demo: lsm571551.github.io/cloud9-draft-coach"
