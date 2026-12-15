/**
 * Analysis tests: composition features, the trained win-rate model,
 * scouting tendencies, recommendations and series sharing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { Registry } from '../src/core/registry.js';
import { CHAMPIONS } from '../src/data/champions.js';
import { CHAMPION_STATS, TENDENCY_DATA, PICK_ORDER_STATS } from '../src/data/analytics.js';
import { MODEL } from '../src/data/model.js';
import {
  FEATURE_NAMES,
  assignRoles,
  championStrength,
  damagePurity,
  matchupFeatures,
  teamComposition,
} from '../src/core/composition.js';
import {
  confidenceLabel,
  draftWinrate,
  explain,
  logitFor,
  pickImpact,
  predict,
  sigmoid,
} from '../src/core/winrate.js';
import { Scouting, smoothedRate } from '../src/core/tendency.js';
import { missingRoles, recommendBans, recommendPicks } from '../src/core/recommend.js';
import { Series } from '../src/core/series.js';
import { decodeSeries, encodeSeries, ShareError } from '../src/core/share.js';

const registry = new Registry(CHAMPIONS);
const scouting = new Scouting(TENDENCY_DATA);
const id = (name) => registry.byName.get(name.toLowerCase()).id;

/** Champion id -> {picks, wins} prior from the GRID aggregates, keyed by id. */
const prior = {};
for (const [key, stats] of Object.entries(CHAMPION_STATS)) {
  const champ = registry.get(key) || registry.byName.get(key.toLowerCase());
  prior[champ ? champ.id : key] = { picks: stats.picks, wins: stats.wins };
}

const options = { registry, prior, model: MODEL };

test('composition aggregates a team correctly', () => {
  const comp = teamComposition([id('Leona'), id('Sejuani'), id('Orianna'), id('Jinx'), id('Ornn')], registry, prior);
  assert.equal(comp.count, 5);
  assert.equal(comp.frontlineBodies, 3); // Leona, Sejuani, Ornn
  assert.equal(comp.engageBodies, 3); // Leona, Sejuani, Ornn (Orianna is peel/setup, not engage)
  assert.ok(comp.cc > 2);
  assert.equal(comp.ranged, 2);
  assert.ok(comp.avgRange >= 300);
  assert.ok(comp.tags.Tank >= 2);
});

test('an empty composition is all zeros, not NaN', () => {
  const comp = teamComposition([], registry, prior);
  assert.equal(comp.count, 0);
  assert.equal(comp.cc, 0);
  assert.equal(Number.isNaN(comp.strength), false);
  assert.equal(damagePurity(comp), 0);
});

test('damage purity detects one-dimensional comps', () => {
  const allAd = { count: 5, ad: 5, ap: 0, hybrid: 0 };
  const split = { count: 5, ad: 2, ap: 2, hybrid: 1 };
  assert.equal(damagePurity(allAd), 1);
  assert.equal(damagePurity(split), 0);
});

test('role assignment gives every pick a distinct role', () => {
  const assignment = assignRoles([id('Ahri'), id('Jinx'), id('Leona'), id('Sejuani'), id('Ornn')], registry);
  const assigned = Object.values(assignment).flat();
  assert.equal(assigned.length, 5);
  assert.equal(new Set(assigned).size, 5);
  assert.deepEqual(assignment.mid, [id('Ahri')]);
  assert.deepEqual(assignment.bot, [id('Jinx')]);
  // A single-role champion is never displaced by a flex pick.
  const flex = assignRoles([id('Ornn'), id('Ahri'), id('Sylas')], registry);
  assert.ok(flex.top.includes(id('Ornn')));
});

test('matchup features are symmetric and zero for an empty draft', () => {
  const empty = matchupFeatures([], [], { registry, prior });
  for (const name of FEATURE_NAMES) assert.equal(empty.features[name], 0, name);
  assert.equal(empty.coverage, 0);

  const blue = [id('Leona'), id('Sejuani'), id('Orianna'), id('Jinx'), id('Ornn')];
  const red = [id('Lulu'), id('Nidalee'), id('Zoe'), id('Ezreal'), id('Gnar')];
  const forward = matchupFeatures(blue, red, { registry, prior });
  const backward = matchupFeatures(red, blue, { registry, prior });
  for (const name of FEATURE_NAMES) {
    assert.ok(Math.abs(forward.features[name] + backward.features[name]) < 1e-9, name);
  }
  assert.ok(forward.features.frontline > 0, 'the CC/frontline comp should lead on frontline');
});

test('champion strength prior is a centred logit', () => {
  assert.equal(championStrength(id('Ahri'), null), 0);
  const strong = championStrength(id('Varus'), prior);
  const weak = championStrength(id('Teemo'), prior);
  assert.equal(Number.isNaN(strong), false);
  assert.notEqual(strong, weak);
});

test('the trained model produces calibrated-looking probabilities', () => {
  const means = {};
  for (const name of FEATURE_NAMES) means[name] = MODEL.means[name];
  const p = predict(means, MODEL, 1);
  assert.ok(Math.abs(p - sigmoid(MODEL.intercept)) < 1e-9);
  assert.ok(p > 0.4 && p < 0.6, `baseline should be near even, got ${p}`);
  assert.ok(MODEL.metrics.holdout.auc > 0.5, 'the shipped model must beat a coin flip on the holdout season');
});

test('partial drafts are shrunk towards 50%', () => {
  const blue = [id('Leona'), id('Sejuani')];
  const red = [id('Lulu')];
  const { features, coverage } = matchupFeatures(blue, red, { registry, prior });
  const full = predict(features, MODEL, 1);
  const early = predict(features, MODEL, coverage);
  assert.ok(Math.abs(early - 0.5) < Math.abs(full - 0.5));
});

test('explain() contributions add up to the logit', () => {
  const blue = [id('Leona'), id('Sejuani'), id('Orianna'), id('Jinx'), id('Ornn')];
  const red = [id('Lulu'), id('Nidalee'), id('Zoe'), id('Ezreal'), id('Gnar')];
  const { features } = matchupFeatures(blue, red, { registry, prior });
  const total = explain(features, MODEL).reduce((sum, row) => sum + row.contribution, 0);
  assert.ok(Math.abs(MODEL.intercept + total - logitFor(features, MODEL)) < 1e-9);
});

test('a stronger champion improves the picking side win probability', () => {
  const picks = { blue: [id('Ahri')], red: [id('Jinx')] };
  // Varus is the most contested champion in the GRID data, Teemo one of the least.
  const strong = pickImpact(id('Varus'), picks, 'blue', options);
  const weak = pickImpact(id('Teemo'), picks, 'blue', options);
  assert.ok(strong.after > strong.before);
  assert.ok(strong.delta > weak.delta);
});

test('win probability and confidence respond to draft state', () => {
  const empty = draftWinrate({ blue: [], red: [] }, options);
  assert.ok(Math.abs(empty.blue - 0.5) < 0.02);
  assert.equal(empty.confidence, 'very low');
  assert.equal(confidenceLabel(1), 'high');

  const blue = ['Leona', 'Sejuani', 'Orianna', 'Jinx', 'Ornn'].map(id);
  const red = ['Lulu', 'Nidalee', 'Zoe', 'Ezreal', 'Gnar'].map(id);
  const full = draftWinrate({ blue, red }, options);
  assert.equal(full.confidence, 'high');
  assert.ok(full.blue + full.red === 1);
  assert.equal(full.blueComposition.count, 5);
});

test('smoothing keeps small samples close to the prior', () => {
  assert.ok(Math.abs(smoothedRate(0, 0, 0.1) - 0.1) < 1e-12);
  const tiny = smoothedRate(2, 2, 0.1);
  const big = smoothedRate(200, 200, 0.1);
  assert.ok(tiny < 0.5, `2/2 should stay below 50%, got ${tiny}`);
  assert.ok(big > 0.95, `200/200 should stay near 100%, got ${big}`);
});

test('the scouting dataset loads real teams with real sample sizes', () => {
  assert.ok(scouting.teamNames().length >= 20);
  const c9 = scouting.report('Cloud9 Kia');
  assert.ok(c9);
  assert.ok(c9.games > 60, `Cloud9 Kia games: ${c9.games}`);
  assert.equal(c9.confidence, 'high');
  assert.ok(c9.signaturePicks.length > 0);
  assert.ok(c9.banTargets.length > 0);
  assert.ok(c9.fearless.drops.length + c9.fearless.rises.length > 0);
  for (const row of c9.signaturePicks) {
    assert.ok(row.picks >= 3);
    assert.ok(row.lift > 1.15);
    assert.equal(row.games, c9.games);
  }
});

test('every scouting insight carries its sample size', () => {
  const report = scouting.report('Team Liquid Alienware');
  for (const row of report.signaturePicks.concat(report.banTargets, report.leftOpen)) {
    assert.equal(typeof row.picks, 'number');
    assert.equal(typeof row.games, 'number');
    assert.ok(row.games >= row.picks);
    assert.ok(['high', 'medium', 'low'].includes(row.confidence));
  }
  assert.ok(report.side.blue + report.side.red >= report.games - 30);
});

test('denial score ranks a real comfort pick above an unused champion', () => {
  const report = scouting.report('Cloud9 Kia');
  const top = report.signaturePicks[0];
  assert.ok(scouting.denialScore('Cloud9 Kia', top.championId) > scouting.denialScore('Cloud9 Kia', id('Teemo')));
});

test('recommendations fill missing roles and stay within the pool', () => {
  const picks = { blue: [id('Ahri')], red: [] };
  assert.deepEqual(missingRoles(picks.blue, registry).sort(), ['bot', 'jungle', 'support', 'top']);
  const recs = recommendPicks({ picks, side: 'blue', registry, prior, model: MODEL, scouting, opponentTeam: 'Cloud9 Kia', limit: 5 });
  assert.equal(recs.length, 5);
  assert.ok(recs[0].reasons.length > 0);
  for (const rec of recs) {
    assert.ok(!picks.blue.includes(rec.championId));
    assert.ok(['top', 'jungle', 'mid', 'bot', 'support', null].includes(rec.roleMatch));
  }
  assert.ok(recs.some((rec) => rec.roleMatch));
});

test('recommendations respect the available pool (Fearless)', () => {
  const available = registry.ids().filter((champId) => champId !== id('Ahri'));
  const recs = recommendPicks({ picks: { blue: [], red: [] }, side: 'blue', registry, prior, model: MODEL, available, limit: 10 });
  assert.ok(recs.every((rec) => rec.championId !== id('Ahri')));
});

test('ban recommendations only target champions the opponent actually plays', () => {
  const bans = recommendBans({ picks: { blue: [], red: [] }, side: 'blue', registry, prior, scouting, opponentTeam: 'Cloud9 Kia', limit: 5 });
  assert.ok(bans.length > 0);
  for (const ban of bans) assert.ok(ban.report.picks > 0);
  assert.ok(bans[0].score >= bans[bans.length - 1].score);
  assert.equal(recommendBans({ picks: { blue: [], red: [] }, side: 'blue', registry, scouting, opponentTeam: 'Nobody' }).length, 0);
});

test('a series survives the share round trip', () => {
  const series = new Series({ format: 'Bo3', registry, blueName: 'Cloud9 Kia', redName: 'FlyQuest' });
  series.currentGame.pick(id('Ahri'));
  const code = encodeSeries(series);
  assert.equal(/^[A-Za-z0-9_-]+$/.test(code), true);
  const restored = decodeSeries(code, Series, { registry });
  assert.equal(restored.blueName, 'Cloud9 Kia');
  assert.equal(restored.currentGame.currentSlot.slot, 2);
  assert.equal(restored.currentGame.slots[0].champion, id('Ahri'));
  assert.throws(() => decodeSeries('not-a-code', Series), ShareError);
  assert.throws(() => decodeSeries(btoa('{}'), Series), ShareError);
});

test('pick order statistics are consistent', () => {
  assert.equal(PICK_ORDER_STATS.length, 10);
  for (const row of PICK_ORDER_STATS) {
    assert.ok(row.pickOrder >= 7 && row.pickOrder <= 20);
    assert.ok(row.wins <= row.games);
  }
});
