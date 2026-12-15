/**
 * Scripted demo: a full Fearless Bo3 between Cloud9 Kia and Team Liquid Alienware.
 *
 * Built so a 3-minute video can be recorded without improvising, and so the
 * numbers on screen agree with the story:
 *
 *   Game 1 - C9 draft their own comfort pool (Renekton, Wukong, Taliyah, Ezreal,
 *            Alistar). The model puts them at 64% and they win.
 *   Game 2 - Fearless has removed those ten champions. TL get their pool
 *            (Xayah, Seraphine, Ashe, Orianna, Rumble), the bar flips to TL at
 *            56%, and TL take the game.
 *   Game 3 - twenty champions are locked. The model calls it 51% either way and
 *            C9 close the series 2-1.
 *
 * The picks are hand-written, not GRID data, but chosen from each team's real
 * most-picked champions so the board matches the scouting card. `tests/demo.test.js`
 * replays this through the real engine: if a name is wrong or a Fearless pick is
 * illegal, the test suite fails.
 */

export const DEMO = {
  blueName: 'Cloud9 Kia',
  redName: 'Team Liquid Alienware',
  format: 'Bo3',
  fearless: true,
  games: [
    {
      winner: 'blue',
      caption: 'Game 1 — C9 draft their own pool. The model reads 64% blue before the game starts.',
      steps: [
        ['ban', 'Varus', 'C9 ban Varus — the most-contested champion in the data set (34% presence).'],
        ['ban', 'Poppy', 'TL answer with Poppy, the strongest jungle in the pool by win rate.'],
        ['ban', 'Maokai', 'C9 remove Maokai.'],
        ['ban', 'Nidalee', 'TL ban Nidalee.'],
        ['ban', 'Ashe', 'C9 ban Ashe — an ADC TL drafts more than most teams.'],
        ['ban', 'Ornn', 'TL close the first ban phase with Ornn.'],
        ['pick', 'Renekton', "Blue first pick: Renekton, one of C9's most-picked champions (21 games)."],
        ['pick', 'Corki', "TL take Corki — their own 23-pick comfort, and the model's weakest bot-side pick."],
        ['pick', 'Jarvan IV', 'Jarvan IV gives TL a reliable engage jungler.'],
        ['pick', 'Wukong', 'C9 answer with Wukong: 15 games in their pool.'],
        ['pick', 'Taliyah', 'Taliyah — 16 games for C9, and the model likes the mid-lane matchup.'],
        ['pick', 'Ryze', 'TL round out the first pick phase with Ryze.'],
        ['ban', 'Yone', 'Red-side bans: Yone.'],
        ['ban', 'Gwen', 'C9 ban Gwen, a late-game side-lane threat.'],
        ['ban', 'Sejuani', 'TL ban Sejuani.'],
        ['ban', 'Camille', 'C9 ban Camille.'],
        ['pick', 'Rakan', "TL take Rakan, their most-picked support (10 games)."],
        ['pick', 'Ezreal', 'C9 lock Ezreal (22 games) — the bar moves further blue.'],
        ['pick', 'Alistar', 'Alistar completes the front line.'],
        ['pick', 'Pantheon', 'TL last pick Pantheon — red always picks last, but C9’s draft edge holds at 64%.'],
      ],
    },
    {
      winner: 'red',
      caption: 'Game 2 — those ten champions are gone. TL get their pool and the bar flips.',
      steps: [
        ['ban', 'Caitlyn', 'C9 open with a Caitlyn ban — the Game 1 ADC pool is in Fearless jail.'],
        ['ban', 'Sivir', 'TL ban Sivir.'],
        ['ban', 'Aphelios', 'C9 ban Aphelios.'],
        ['ban', 'Jhin', 'TL ban Jhin — six ADCs off the board before a single pick.'],
        ['ban', 'Ziggs', 'C9 ban Ziggs.'],
        ['ban', 'Bard', 'TL ban Bard.'],
        ['pick', 'Gnar', 'Blue first pick Gnar, 19 games in C9’s pool.'],
        ['pick', 'Xayah', 'TL take Xayah — 57% win rate, their strongest ADC.'],
        ['pick', 'Seraphine', 'Seraphine: 7 games for TL, 56% win rate.'],
        ['pick', 'Vi', 'C9 take Vi.'],
        ['pick', 'Aurora', 'Aurora gives C9 a flex mid.'],
        ['pick', 'Ashe', "TL add Ashe — the scouting card's third signature pick."],
        ['ban', 'Braum', 'Red-side bans: Braum.'],
        ['ban', 'Milio', 'C9 ban Milio.'],
        ['ban', 'Lulu', 'TL ban Lulu.'],
        ['ban', 'Janna', 'C9 ban Janna.'],
        ['pick', 'Orianna', 'TL pick Orianna.'],
        ['pick', 'Kalista', 'C9 answer with Kalista.'],
        ['pick', 'Nautilus', 'Nautilus completes the C9 draft.'],
        ['pick', 'Rumble', 'TL last pick Rumble — the model now reads 56% red, and TL take Game 2.'],
      ],
    },
    {
      winner: 'blue',
      caption: 'Game 3 — 20 champions are locked. The model calls it a coin flip; C9 close it out.',
      steps: [
        ['ban', 'Sylas', "C9 ban Sylas — TL's most flexible counter-pick."],
        ['ban', 'Akali', 'TL ban Akali.'],
        ['ban', 'Vex', 'C9 ban Vex, the anti-dive mid.'],
        ['ban', 'Diana', 'TL ban Diana.'],
        ['ban', 'Xin Zhao', 'C9 ban Xin Zhao.'],
        ['ban', 'Lee Sin', 'TL ban Lee Sin.'],
        ['pick', 'Yone', 'Blue first pick Yone — C9 reach into the deep pool.'],
        ['pick', 'Galio', 'TL take Galio.'],
        ['pick', 'Gragas', 'Gragas gives TL a second engage threat.'],
        ['pick', 'Jinx', 'C9 lock Jinx as the scaling win condition.'],
        ['pick', 'Zac', 'Zac: the model rewards the frontline-plus-engage package.'],
        ['pick', 'Kai’Sa', 'TL answer with Kai’Sa.'],
        ['ban', 'Thresh', 'Red-side bans: Thresh.'],
        ['ban', 'Nami', 'C9 ban Nami.'],
        ['ban', 'Renata Glasc', 'TL ban Renata Glasc.'],
        ['ban', 'Zilean', 'C9 ban Zilean.'],
        ['pick', 'Neeko', 'TL pick Neeko.'],
        ['pick', 'Gwen', 'C9 take Gwen for the side lane.'],
        ['pick', 'Lulu', 'Lulu rounds out the C9 draft.'],
        ['pick', 'Poppy', 'TL last pick Poppy. Series 2-1 to Cloud9 Kia.'],
      ],
    },
  ],
};

/** Convert "Kai’Sa" style names to registry lookups. */
export function normalizeName(name) {
  return name.replace(/[’']/g, "'").toLowerCase();
}
