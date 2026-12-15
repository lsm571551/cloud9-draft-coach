/**
 * Rules-engine tests: draft order, Fearless Draft, series state.
 * Run with `npm test` (node --test, no dependencies).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DRAFT_SEQUENCE,
  PICK_SLOTS,
  pickSlotNumber,
  slotLabel,
  fearlessLockedChampions,
} from '../src/core/draft-order.js';
import { Draft, DraftError } from '../src/core/draft.js';
import { Series } from '../src/core/series.js';
import { Registry } from '../src/core/registry.js';
import { CHAMPIONS } from '../src/data/champions.js';

const registry = new Registry(CHAMPIONS);
const champ = (name) => registry.byName.get(name.toLowerCase()).id;

/** Fill a whole draft alternating through the pool, skipping locked champions. */
function fill(draft, pool) {
  let index = 0;
  while (!draft.isComplete) {
    const id = pool[index++];
    if (draft.legality(id)) continue;
    draft.pick(id);
  }
  return draft;
}
const fullPool = registry.ids();

test('draft order is the standard pro sequence', () => {
  assert.equal(DRAFT_SEQUENCE.length, 20); // 10 bans + 10 picks
  assert.equal(DRAFT_SEQUENCE.filter((s) => s.kind === 'ban').length, 10);
  assert.equal(DRAFT_SEQUENCE.filter((s) => s.kind === 'pick').length, 10);
  assert.equal(PICK_SLOTS.length, 10);

  // Bans alternate starting with blue; picks 7/8/9 are blue/red/red.
  assert.deepEqual(
    DRAFT_SEQUENCE.slice(0, 6).map((s) => `${s.kind}:${s.side}`),
    ['ban:blue', 'ban:red', 'ban:blue', 'ban:red', 'ban:blue', 'ban:red'],
  );
  assert.deepEqual(
    DRAFT_SEQUENCE.slice(6, 12).map((s) => `${s.kind}:${s.side}`),
    ['pick:blue', 'pick:red', 'pick:red', 'pick:blue', 'pick:blue', 'pick:red'],
  );
  assert.deepEqual(
    DRAFT_SEQUENCE.slice(12, 16).map((s) => `${s.kind}:${s.side}`),
    ['ban:red', 'ban:blue', 'ban:red', 'ban:blue'],
  );
  assert.deepEqual(
    DRAFT_SEQUENCE.slice(16, 20).map((s) => `${s.kind}:${s.side}`),
    ['pick:red', 'pick:blue', 'pick:blue', 'pick:red'],
  );
});

test('each side gets 5 bans and 5 picks, red always picks last', () => {
  assert.equal(pickSlotNumber('blue', 1), 7);
  assert.equal(pickSlotNumber('red', 5), 20);
  assert.equal(slotLabel(7), 'Blue pick 1');
  assert.equal(slotLabel(20), 'Red pick 5');
  assert.equal(slotLabel(13), 'Red ban 4');
  assert.throws(() => pickSlotNumber('blue', 6), RangeError);
});

test('a draft rejects duplicate champions and unknown ids', () => {
  const draft = new Draft({ registry });
  const ahri = champ('Ahri');
  draft.pick(ahri);
  assert.throws(() => draft.pick(ahri), (error) => {
    assert.ok(error instanceof DraftError);
    assert.equal(error.code, 'already_used');
    return true;
  });
  assert.throws(() => draft.pick('NotAChampion'), (error) => error.code === 'unknown_champion');
});

test('Fearless-locked champions cannot be drafted again', () => {
  const draft = new Draft({ registry, locked: [champ('Ahri')] });
  assert.throws(() => draft.pick(champ('Ahri')), (error) => error.code === 'fearless_locked');
  assert.equal(draft.actionCount, 0);
  // ...but they are not "used" by the game itself
  assert.equal(draft.used().size, 0);
});

test('undo and redo walk the draft history', () => {
  const draft = new Draft({ registry });
  draft.pick(champ('Ahri'));
  draft.pick(champ('Jinx'));
  assert.equal(draft.actionCount, 2);
  assert.equal(draft.undo(), true);
  assert.equal(draft.actionCount, 1);
  assert.equal(draft.redo(), true);
  assert.equal(draft.actionCount, 2);
  assert.equal(draft.slots[1].champion, champ('Jinx'));
  draft.undo();
  draft.undo();
  assert.equal(draft.undo(), false);
  assert.equal(draft.actionCount, 0);
});

test('a draft completes after 20 picks and 10 bans', () => {
  const draft = fill(new Draft({ registry }), fullPool);
  assert.equal(draft.isComplete, true);
  assert.equal(draft.picks('blue').length, 5);
  assert.equal(draft.picks('red').length, 5);
  assert.equal(draft.bans('blue').length, 5);
  assert.equal(draft.bans('red').length, 5);
  assert.equal(draft.used().size, 20);
  assert.equal(draft.currentSlot, null);
  assert.throws(() => draft.pick(fullPool[0]), (error) => error.code === 'draft_complete');
});

test('Draft round-trips through JSON', () => {
  const draft = fill(new Draft({ registry, blueName: 'C9', redName: 'TL' }), fullPool);
  draft.setWinner('blue');
  const restored = Draft.fromJSON(draft.toJSON(), { registry });
  assert.deepEqual(restored.toJSON(), draft.toJSON());
  assert.equal(restored.winner, 'blue');
});

test('series accumulates the Fearless pool game by game', () => {
  const series = new Series({ format: 'Bo3', registry });
  assert.equal(series.fearlessCount(0), 0);

  const game1 = series.currentGame;
  fill(game1, fullPool);
  series.setGameWinner('blue');
  assert.equal(series.score().blue, 1);
  assert.equal(series.canStartNextGame(), true);

  const game2 = series.startNextGame();
  assert.equal(series.fearlessCount(1), 10);
  const locked = series.lockedForGame(1);
  for (const id of game1.picks().blue.concat(game1.picks().red)) {
    assert.ok(locked.has(id), `${id} should be locked in game 2`);
    assert.equal(game2.legality(id).code, 'fearless_locked');
  }
  // bans are not carried in Fearless
  assert.equal(game2.legality(game1.bans().blue[0]), null);
});

test('series stops after the deciding game and never invents a Game 4', () => {
  const series = new Series({ format: 'Bo3', registry });
  fill(series.currentGame, fullPool);
  series.setGameWinner('blue');
  fill(series.startNextGame(), fullPool);
  series.setGameWinner('blue');
  assert.equal(series.winner(), 'blue');
  assert.equal(series.isDecided, true);
  assert.equal(series.canStartNextGame(), false);
  assert.throws(() => series.startNextGame(), (error) => error.code === 'series_decided');
});

test('a Bo5 can reach Game 5 with 40 champions removed by Fearless', () => {
  const series = new Series({ format: 'Bo5', registry });
  for (let i = 0; i < 5; i += 1) {
    fill(series.currentGame, fullPool);
    // 2-2 going into Game 5, then blue closes it out.
    series.setGameWinner(i === 4 ? 'blue' : i % 2 === 0 ? 'blue' : 'red');
    if (i < 4) series.startNextGame();
  }
  assert.equal(series.games.length, 5);
  assert.equal(series.fearlessCount(4), 40);
  assert.equal(series.score().blue, 3);
  assert.equal(series.score().red, 2);
  assert.equal(series.winner(), 'blue');
  assert.equal(series.canStartNextGame(), false, 'all five games are played');
});

test('series refuses to start a game before the current one is finished', () => {
  const series = new Series({ format: 'Bo3', registry });
  assert.throws(() => series.startNextGame(), (error) => error.code === 'game_incomplete');
  fill(series.currentGame, fullPool);
  assert.throws(() => series.startNextGame(), (error) => error.code === 'winner_missing');
  series.setGameWinner('red');
  const next = series.startNextGame();
  assert.equal(next.actionCount, 0);
});

test('series round-trips through JSON including winners and notes', () => {
  const series = new Series({ format: 'Bo3', registry, blueName: 'Cloud9 Kia', redName: 'FlyQuest' });
  fill(series.currentGame, fullPool);
  series.setGameWinner('red');
  series.notes = 'Game 1: lost priority in bot lane';
  const restored = Series.fromJSON(series.toJSON(), { registry });
  assert.equal(restored.score().red, 1);
  assert.equal(restored.notes, series.notes);
  assert.equal(restored.fearlessCount(0), 0);
  assert.deepEqual(restored.currentGame.toJSON(), series.currentGame.toJSON());
});

test('fearlessLockedChampions helper collects picks from past games only', () => {
  const a = fill(new Draft({ registry }), fullPool);
  const locked = fearlessLockedChampions([a]);
  assert.equal(locked.size, 10);
  assert.ok(locked.has(a.picks().blue[0]));
  assert.equal(fearlessLockedChampions([a], { includeBans: true }).size, 20);
});
