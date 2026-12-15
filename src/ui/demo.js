/**
 * Scripted demo: a full Fearless Bo3 between Cloud9 Kia and Team Liquid
 * Alienware, built so a 3-minute video can be recorded without improvising.
 *
 * The drafts are hand-written (not GRID data) and use each team's real comfort
 * picks from the scouting dataset, so the panels show the same story the
 * narration tells:
 *   Game 1 - C9 drafts front-to-back, TL answers with a dive comp.
 *   Game 2 - Fearless has removed C9's Game 1 pool; both teams reach deeper.
 *   Game 3 - 20 champions are gone, and the scouting card decides the bans.
 */

export const DEMO = {
  blueName: 'Cloud9 Kia',
  redName: 'Team Liquid Alienware',
  format: 'Bo3',
  fearless: true,
  games: [
    {
      winner: 'blue',
      caption: 'Game 1 — C9 first-picks Corki and builds a front-to-back comp around it.',
      steps: [
        ['ban', 'Varus', "C9 ban Varus — the most-contested champion in the dataset (34% presence)."],
        ['ban', 'Pantheon', 'TL answer with Pantheon, their most-banned champion against them.'],
        ['ban', 'Orianna', 'C9 remove Orianna to slow TL’s mid priority.'],
        ['ban', 'Karma', 'TL ban Karma — C9’s flexible support pick.'],
        ['ban', 'Lucian', 'C9 ban the Lucian lane bully.'],
        ['ban', 'Nocturne', 'TL close the ban phase with Nocturne.'],
        ['pick', 'Corki', 'Blue first pick: Corki, C9’s most-picked champion (23 games).'],
        ['pick', 'Ezreal', "Red double-pick starts with Ezreal — TL's own comfort ADC."],
        ['pick', 'Renekton', 'Renekton gives TL early lane priority for the first dragon.'],
        ['pick', 'Alistar', 'C9 lock Alistar: engage and peel for Corki.'],
        ['pick', 'Gnar', 'Gnar completes C9’s front line.'],
        ['pick', 'Vi', 'TL take Vi for a reliable dive onto the Corki.'],
        ['ban', 'Ziggs', 'Red-side bans: Ziggs, the champion opponents ban against TL most often.'],
        ['ban', 'Gwen', 'C9 remove Gwen, a late-game side-lane threat.'],
        ['ban', 'Bard', 'TL ban Bard.'],
        ['ban', 'Yone', 'C9 ban Yone.'],
        ['pick', 'Taliyah', 'TL round out the dive with Taliyah.'],
        ['pick', 'Ambessa', 'C9 answer with Ambessa for side-lane pressure.'],
        ['pick', 'Skarner', 'Skarner: the frontline body the model rewards for C9.'],
        ['pick', 'Rakan', 'TL last pick Rakan — red always picks last, and it shows in the win-rate bar.'],
      ],
    },
    {
      winner: 'red',
      caption: 'Game 2 — Fearless removed 10 champions; watch both pools get deeper.',
      steps: [
        ['ban', 'Caitlyn', 'C9 open with a Caitlyn ban — Game 1’s ADC pool is gone.'],
        ['ban', 'Jhin', 'TL ban Jhin.'],
        ['ban', 'Sivir', 'C9 ban Sivir.'],
        ['ban', 'Aphelios', 'TL ban Aphelios.'],
        ['ban', 'Kalista', 'C9 ban Kalista.'],
        ['ban', 'Xayah', 'TL ban Xayah — six ADCs off the board before the first pick.'],
        ['pick', 'Varus', 'Blue first pick Varus: banned in Game 1, available now.'],
        ['pick', 'Leona', 'TL take Leona for the level-2 all-in.'],
        ['pick', 'Sejuani', 'Sejuani gives TL a tank jungler with hard CC.'],
        ['pick', 'Azir', 'C9 stabilise the mid lane with Azir.'],
        ['pick', "K'Sante", 'K’Sante replaces Gnar on the blue side.'],
        ['pick', 'Ashe', 'TL lock Ashe for pick-off pressure.'],
        ['ban', 'Poppy', 'Red-side bans: Poppy, to protect the dive.'],
        ['ban', 'Lulu', 'C9 ban Lulu.'],
        ['ban', 'Milio', 'TL ban Milio.'],
        ['ban', 'Braum', 'C9 ban Braum.'],
        ['pick', 'Nautilus', 'TL add Nautilus — three hard-engage champions.'],
        ['pick', 'Jayce', 'C9 answer with Jayce for early poke.'],
        ['pick', 'Maokai', 'Maokai rounds out C9’s frontline.'],
        ['pick', 'Ahri', 'TL close with Ahri; the dive comp is complete and TL take Game 2.'],
      ],
    },
    {
      winner: 'blue',
      caption: 'Game 3 — 20 champions are locked by Fearless. This is where the scouting card earns its keep.',
      steps: [
        ['ban', 'Sylas', "C9 ban Sylas — TL's most flexible counter-pick."],
        ['ban', 'Akali', 'TL ban Akali.'],
        ['ban', 'Vex', 'C9 ban Vex, the anti-dive mid.'],
        ['ban', 'Diana', 'TL ban Diana.'],
        ['ban', 'Xin Zhao', 'C9 ban Xin Zhao.'],
        ['ban', 'Lee Sin', 'TL ban Lee Sin.'],
        ['pick', 'Yone', 'Blue first pick Yone — C9 reach into the deep pool.'],
        ['pick', 'Orianna', 'TL take the Orianna they lost in Game 1’s bans.'],
        ['pick', 'Wukong', 'Wukong gives TL a second engage threat.'],
        ['pick', 'Jinx', 'C9 lock Jinx as the scaling win condition.'],
        ['pick', 'Rell', 'Rell: the model likes the frontline-plus-engage package.'],
        ['pick', 'Gragas', 'TL answer with Gragas.'],
        ['ban', 'Thresh', 'Red-side bans: Thresh.'],
        ['ban', 'Nami', 'C9 ban Nami.'],
        ['ban', 'Renata Glasc', 'TL ban Renata Glasc.'],
        ['ban', 'Zilean', 'C9 ban Zilean.'],
        ['pick', 'Galio', 'TL pick Galio to answer the magic damage.'],
        ['pick', 'Gwen', 'C9 take Gwen for the side lane.'],
        ['pick', 'Zac', 'Zac gives C9 the engage the win-rate bar is asking for.'],
        ['pick', 'Kai’Sa', 'TL last pick Kai’Sa. C9’s draft edge holds — series 2-1.'],
      ],
    },
  ],
};

/** Convert "Kai’Sa" style names to registry lookups. */
export function normalizeName(name) {
  return name.replace(/[’']/g, "'").toLowerCase();
}
