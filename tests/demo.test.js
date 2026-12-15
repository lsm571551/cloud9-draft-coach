/**
 * The demo video is recorded from the app's scripted demo, so the script itself
 * is a deliverable: replay it through the real engine and fail loudly if a
 * champion name is wrong, a pick is illegal, or the series does not end 2-1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { DEMO, normalizeName } from '../src/ui/demo.js';
import { Registry } from '../src/core/registry.js';
import { CHAMPIONS } from '../src/data/champions.js';
import { Series } from '../src/core/series.js';
import { compositionNotes, matchupFeatures } from '../src/core/composition.js';
import { draftWinrate } from '../src/core/winrate.js';
import { MODEL } from '../src/data/model.js';

const registry = new Registry(CHAMPIONS);
const resolve = (name) => registry.byName.get(normalizeName(name));

test('every champion in the demo script resolves to a real champion id', () => {
  for (const game of DEMO.games) {
    for (const [kind, name] of game.steps) {
      assert.ok(['ban', 'pick'].includes(kind), `bad step kind: ${kind}`);
      assert.ok(resolve(name), `unknown champion in demo: ${name}`);
    }
  }
});

test('the demo replays as a legal Fearless Bo3 and ends 2-1', () => {
  const series = new Series({
    blueName: DEMO.blueName,
    redName: DEMO.redName,
    format: DEMO.format,
    fearless: DEMO.fearless,
    registry,
  });

  for (const [gameIndex, game] of DEMO.games.entries()) {
    assert.equal(series.currentGameIndex, gameIndex);
    for (const [, name] of game.steps) {
      const champ = resolve(name);
      assert.doesNotThrow(() => series.currentGame.pick(champ.id), `step ${name} should be legal`);
    }
    assert.equal(series.currentGame.isComplete, true, `game ${gameIndex + 1} should be fully drafted`);
    assert.equal(series.currentGame.picks('blue').length, 5);
    assert.equal(series.currentGame.picks('red').length, 5);
    series.setGameWinner(game.winner, gameIndex);
    if (gameIndex < DEMO.games.length - 1) {
      assert.equal(series.canStartNextGame(), true);
      series.startNextGame();
    }
  }

  assert.deepEqual(series.score(), { blue: 2, red: 1 });
  assert.equal(series.winner(), 'blue');
  assert.equal(series.fearlessCount(2), 20, 'Game 3 should have 20 champions locked by Fearless');
});

test('the demo produces a real draft read, not a flat bar', () => {
  const series = new Series({ format: 'Bo1', registry, blueName: DEMO.blueName, redName: DEMO.redName });
  const game = DEMO.games[0];
  for (const [, name] of game.steps) series.currentGame.pick(resolve(name).id);
  const picks = series.currentGame.picks();
  const winrate = draftWinrate(picks, { registry, model: MODEL });
  assert.ok(winrate.blue > 0.5 && winrate.blue < 0.75, `C9 draft probability: ${winrate.blue}`);
  const { blue, red } = matchupFeatures(picks.blue, picks.red, { registry });
  assert.ok(blue.frontlineBodies >= 2, 'the C9 demo comp should have a front line');
  assert.ok(compositionNotes(blue, red).length > 0);
});
