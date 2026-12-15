# Demo video — 3-minute script

**Target length: 2:50.** Public on YouTube. Record at 1440×900 or larger, browser at 100%
zoom, dark room, notifications off. The app has a **▶ Demo** button that plays a scripted
Fearless Bo3 by itself (520 ms per action), so the draft footage needs no improvisation —
record one clean take with the demo running and talk over it. The demo's own captions
appear in a bar above the board, so the video can follow without the narration.

Live app: **https://lsm571551.github.io/cloud9-draft-coach/**

## What the demo series is designed to show

| Game | What happens | What the screen proves |
| --- | --- | --- |
| 1 | C9 draft their own pool; the bar reads **64% blue** | the model agrees with the draft a coach would call good |
| 2 | Fearless removed ten champions; TL get theirs; the bar flips to **56% red** | the same board, opposite read — and the rule that caused it |
| 3 | 20 champions locked; the bar reads **51% blue** | a genuinely even draft — the model does not invent certainty |

C9 win 2–1. The demo drafts are hand-written from each team's most-picked champions (not
GRID match data), so the board agrees with the scouting card; `tests/demo.test.js` replays
the whole series through the real rules engine on every test run.

## Before recording

1. Open the live URL in a fresh tab (empty local storage → a clean Game 1).
2. Window about 1440×900 so the board, the win-rate card and the pool are visible at once.
3. Close other tabs; disable notifications.
4. Put this script on a second screen or your phone.

## Shot list and narration

### 0:00–0:20 — The problem (screen: the empty board)

> "Every League coach prepares a series the same way: a spreadsheet, a notes app and
> memory. And the part a spreadsheet cannot do is the part that decides a series —
> **Fearless Draft**. Every champion played in Game 1 is gone by Game 3. In a Game 5, forty
> champions are off the board. DraftCoach runs that rule, and puts the opponent's real
> tendencies next to it."

*On screen: point at the 20-slot board, then the "Fearless" switch.*

### 0:20–1:05 — Scouting before the first ban (screen: **Scouting** tab)

> "This is Team Liquid Alienware — 57 games from the LCS in the data set. Their signature
> picks: Lee Sin at nearly five times the league rate, Seraphine, Jarvan IV. They ban Varus
> 21 times. And the Fearless question: Orianna, Sion and Ryze each show up five times in
> their Game 1s and once in Game 3 and later. Their Game 1 comfort plan is exactly what
> Fearless takes away — that is a ban-list decision with a sample size next to it."

*On screen: scroll the five scouting cards: signature picks → ban priorities → what they
leave open → Fearless shift → side preference. Hover the confidence tag.*

### 1:05–1:55 — Draft the series (screen: **Champions** tab, press **▶ Demo**)

> "Now the draft, in the real pro order — three bans each, blue first pick, red last,
> verified against 1,736 pro drafts. C9 draft their own pool: Renekton, Wukong, Taliyah,
> then Ezreal and Alistar. Watch the bar: it starts at fifty with no picks, deliberately,
> and lands at sixty-four for C9 by the last pick."

*On screen: let Game 1 run. Point at a filled slot, then at the bar and the three
advantages/deficits lines beneath it.*

> "Every point on that bar is the same vocabulary a coach uses: champion strength, lane
> strength, early power, range. It is a small logistic regression fitted on real drafts, and
> it is honest — hold-out AUC 0.57. Draft-only prediction is weak signal, and the Model tab
> says so with the numbers."

### 1:55–2:35 — Fearless across games (screen: Game 2 → Game 3)

> "Game 1 goes to C9. Start Game 2 — ten champions are now locked, shown in the Fearless
> pool, and the board greys them out. Try to pick one and the engine refuses with the
> reason. TL get their own pool this time: Xayah, Seraphine, Ashe, Orianna, Rumble. The bar
> flips to fifty-six for TL — and TL win the game. By Game 3, twenty champions are gone and
> the model calls it fifty-one-fifty, which is what an even draft should look like."

*On screen: click **Start Game 2**; show the greyed-out grid and the Fearless pool; in Game
3 click a locked champion once to show the refusal toast; open **Coach** during the last ban
to show one recommendation with its reasons.*

### 2:35–2:50 — Close

> "Notes, save, a share code, JSON export. It runs in the browser with no install, no account
> and no backend — built in WebStorm with JetBrains Air and Junie, and the rules engine is
> tested to the last legal pick. Draft smarter."

## Screen-recording checklist

- [ ] Starts on the empty board with the demo's team names in place.
- [ ] Scouting tab: opponent stays **Team Liquid Alienware**.
- [ ] One deliberate illegal pick, to show the Fearless refusal (a Game 3 lock is a good one).
- [ ] Model tab on screen ~8 seconds: hold-out AUC, accuracy, log loss, calibration table.
- [ ] Series ends 2–1 with the C9 score highlighted.
- [ ] If a demo step is missed: **■ Stop**, then **▶ Demo** again for a clean take.

## Narration numbers (all from the app / repo)

| Claim | Source |
| --- | --- |
| 1,736 pro drafts from 745 series | `data/champion-stats.json` meta |
| hold-out AUC 0.568, log loss 0.6887 | `data/model.json` → Model tab |
| TL 57 games; Lee Sin 6/57 ≈ 4.8× | Scouting tab |
| Orianna/Sion/Ryze 5 → 1 (Game 1 → Game 3+) | Scouting → Fearless shift |
| 64% → 56% → 51% across the three games | the win-rate card during the demo |
| 20 champions locked by Game 3, 40 by Game 5 | the Fearless engine |

## Optional 30-second cut (for X / LinkedIn)

"Fearless Draft is the hardest thing to run on a spreadsheet: a Game 5 can lose 40 champions.
DraftCoach enforces it, and shows the opponent's Game 1 comfort picks that Fearless will take
away — from 1,736 real pro drafts. Live demo: lsm571551.github.io/cloud9-draft-coach"
