/**
 * Live draft win-rate model.
 *
 * The model is a logistic regression over the composition features from
 * `composition.js`, fitted on real professional drafts from the official GRID
 * dataset (LCK / LEC / LCS / LTA, 2025-2026). `data/model.json` carries the
 * weights, the feature means/stds used for standardisation, and the held-out
 * metrics, so the numbers shown in the UI can be checked against the repo.
 *
 * It is deliberately small and interpretable: a coach can read `explain()` and
 * see *why* the bar moved, which is the point of the tool — not a black box.
 */

import { FEATURE_NAMES, matchupFeatures } from './composition.js';

export const FALLBACK_MODEL = Object.freeze({
  version: 0,
  features: FEATURE_NAMES,
  intercept: 0,
  weights: Object.fromEntries(FEATURE_NAMES.map((name) => [name, 0])),
  means: Object.fromEntries(FEATURE_NAMES.map((name) => [name, 0])),
  stds: Object.fromEntries(FEATURE_NAMES.map((name) => [name, 1])),
  metrics: null,
  note: 'No trained model loaded - probabilities stay at 50%.',
});

export const sigmoid = (z) => 1 / (1 + Math.exp(-z));

/** Standardise a feature vector and return the logit. */
export function logitFor(features, model) {
  let z = model.intercept ?? 0;
  for (const name of model.features || FEATURE_NAMES) {
    const weight = model.weights?.[name] ?? 0;
    if (!weight) continue;
    const mean = model.means?.[name] ?? 0;
    const std = model.stds?.[name] || 1;
    z += weight * (((features[name] ?? 0) - mean) / std);
  }
  return z;
}

/**
 * Blue-side win probability.
 * @param {Record<string, number>} features output of matchupFeatures()
 * @param {object} [model]
 * @param {number} [coverage] 0..1, how complete the draft is; partial drafts are
 *   shrunk towards 50% so the bar does not jump on the first pick.
 */
export function predict(features, model = FALLBACK_MODEL, coverage = 1) {
  // Nothing has been drafted: 50% is the honest answer, not the intercept.
  if (coverage <= 0) return 0.5;
  const z = logitFor(features, model);
  const shrink = 0.12 + 0.88 * Math.max(0, Math.min(1, coverage));
  const p = sigmoid(z);
  return 0.5 + (p - 0.5) * shrink;
}

/**
 * Per-feature contribution in logit units, sorted by absolute size.
 * Positive = helps blue, negative = helps red.
 */
export function explain(features, model = FALLBACK_MODEL) {
  const rows = [];
  for (const name of model.features || FEATURE_NAMES) {
    const weight = model.weights?.[name] ?? 0;
    const mean = model.means?.[name] ?? 0;
    const std = model.stds?.[name] || 1;
    const z = ((features[name] ?? 0) - mean) / std;
    rows.push({ feature: name, value: features[name] ?? 0, z, weight, contribution: weight * z });
  }
  return rows.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
}

const LABELS = {
  strength: 'champion pool strength',
  strengthTop: 'star power',
  strengthFloor: 'weakest link',
  top: 'top-lane strength',
  jungle: 'jungle strength',
  mid: 'mid-lane strength',
  bot: 'bot-lane strength',
  support: 'support strength',
  cc: 'crowd control',
  frontline: 'frontline',
  engage: 'engage',
  peel: 'peel',
  mobility: 'mobility',
  early: 'early-game power',
  late: 'late-game scaling',
  melee: 'melee/front-to-back profile',
  range: 'range/siege',
  purity: 'damage-type mix',
};

/** Coach-readable sentences for the biggest model drivers. */
export function explainText(features, model, side = 'blue', limit = 3) {
  const rows = explain(features, model).slice(0, limit);
  const sign = side === 'blue' ? 1 : -1;
  return rows.map((row) => {
    const helps = row.contribution * sign > 0;
    const points = Math.abs(row.contribution) * 4.3; // logit -> approximate percentage points near 50%
    return {
      feature: row.feature,
      label: LABELS[row.feature] || row.feature,
      helps,
      points: Number(points.toFixed(1)),
      text: `${helps ? 'Advantage' : 'Deficit'} in ${LABELS[row.feature] || row.feature} (≈${points.toFixed(1)} pts)`,
    };
  });
}

/**
 * Win probability for a draft state, for one side's perspective.
 * @param {{blue: string[], red: string[]}} picks
 */
export function draftWinrate(picks, { registry, prior = null, model = FALLBACK_MODEL } = {}) {
  const { features, blue, red, coverage } = matchupFeatures(picks.blue, picks.red, { registry, prior });
  const blueP = predict(features, model, coverage);
  return {
    blue: blueP,
    red: 1 - blueP,
    features,
    blueComposition: blue,
    redComposition: red,
    coverage,
    confidence: confidenceLabel(coverage),
  };
}

export function confidenceLabel(coverage) {
  if (coverage <= 0.2) return 'very low';
  if (coverage <= 0.5) return 'low';
  if (coverage <= 0.8) return 'medium';
  return 'high';
}

/**
 * How much would adding `championId` to `side` change the win probability?
 * This is the number behind every recommendation ("+2.4%").
 */
export function pickImpact(championId, picks, side, options) {
  const base = draftWinrate(picks, options);
  const next = {
    blue: picks.blue.slice(),
    red: picks.red.slice(),
  };
  next[side].push(championId);
  const after = draftWinrate(next, options);
  return {
    before: base[side],
    after: after[side],
    delta: after[side] - base[side],
    opponentDelta: after[side === 'blue' ? 'red' : 'blue'] - base[side === 'blue' ? 'red' : 'blue'],
  };
}
