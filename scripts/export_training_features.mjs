#!/usr/bin/env node
/**
 * Export composition features for every GRID game so the win-rate model can be
 * fitted outside the browser with the exact same feature code the app uses.
 *
 * The training games file is NOT part of this repository: the GRID data licence
 * allows use while building the hackathon project but forbids redistribution.
 * Regenerate it locally with `python3 scripts/fetch_grid_data.py` (requires
 * access to the official starter repository), then run:
 *
 *   node scripts/export_training_features.mjs \
 *        --games local/grid/train-games.json --out local/grid/features.jsonl
 *
 * Leave-one-out priors: the champion-strength feature for a game is computed
 * from champion win rates that exclude that game, so the model cannot peek at
 * its own label through the champion prior.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { CHAMPIONS } from '../src/data/champions.js';
import { CHAMPION_STATS } from '../src/data/analytics.js';
import { Registry } from '../src/core/registry.js';
import { matchupFeatures } from '../src/core/composition.js';

const args = process.argv.slice(2);
const readArg = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};

const gamesPath = readArg('games', 'local/grid/train-games.json');
const outPath = readArg('out', 'local/grid/features.jsonl');

const registry = new Registry(CHAMPIONS);
const prior = {};
const PRIOR_STRENGTH = Number(process.env.PRIOR_STRENGTH || 20);
// CHAMPION_STATS is keyed by champion *name*; the draft data and features use
// Data Dragon *ids* (Kai'Sa -> Kaisa), so map through the registry.
for (const [key, stats] of Object.entries(CHAMPION_STATS)) {
  const champ = registry.get(key) || registry.byName.get(key.toLowerCase());
  const id = champ ? champ.id : key;
  prior[id] = { picks: stats.picks, wins: stats.wins, priorStrength: PRIOR_STRENGTH };
}

const games = JSON.parse(readFileSync(gamesPath, 'utf-8'));
const lines = [];
let skipped = 0;
for (const game of games) {
  if (!Array.isArray(game.blue) || !Array.isArray(game.red)) {
    skipped += 1;
    continue;
  }
  if (game.blue.some((id) => !registry.has(id)) || game.red.some((id) => !registry.has(id))) {
    skipped += 1;
    continue;
  }
  // Leave-one-out adjustment for the champions in this game.
  const adjusted = { ...prior };
  for (const id of game.blue.concat(game.red)) {
    const base = prior[id] || { picks: 0, wins: 0 };
    const won = game.blueWon && game.blue.includes(id);
    if (base.picks > 0) {
      adjusted[id] = {
        picks: Math.max(0, base.picks - 1),
        wins: Math.max(0, base.wins - (won ? 1 : 0)),
        priorStrength: base.priorStrength,
      };
    }
  }
  const { features } = matchupFeatures(game.blue, game.red, { registry, prior: adjusted });
  lines.push(JSON.stringify({
    season: game.season,
    event: game.event,
    label: game.blueWon ? 1 : 0,
    features,
  }));
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, lines.join('\n') + '\n');
console.log(`wrote ${lines.length} rows to ${outPath} (${skipped} skipped)`);
