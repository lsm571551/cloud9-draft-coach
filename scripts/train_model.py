#!/usr/bin/env python3
"""Fit the DraftCoach draft win-rate model on real GRID drafts.

Pipeline
  1. python3 scripts/fetch_grid_data.py            -> local/grid/train-games.json
  2. node scripts/export_training_features.mjs     -> local/grid/features.jsonl
  3. python3 scripts/train_model.py                -> data/model.json
  4. python3 scripts/build_data.py                 -> src/data/model.js

The split is chronological: fit on the 2025 season, report on the unseen 2026
season. That is the honest way to state "how well does this predict", and it is
the number shown in the app's Model tab and in docs/METHODOLOGY.md.

Model: L2-regularised logistic regression on standardised composition features.
Why so small? A coach has to be able to read the explanation; and with ~1.7k
games a 11-feature model already saturates what the data supports.
"""
import json
import os
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FEATURES = os.path.join(ROOT, 'local', 'grid', 'features.jsonl')
OUT = os.path.join(ROOT, 'data', 'model.json')
L2 = float(os.environ.get('L2', '5.0'))


def load_rows(path):
    rows = []
    with open(path, encoding='utf-8') as handle:
        for line in handle:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def design(rows, feature_names, means=None, stds=None, fit=False):
    X = np.array([[row['features'][name] for name in feature_names] for row in rows], dtype=float)
    y = np.array([row['label'] for row in rows], dtype=float)
    if fit:
        means = X.mean(axis=0)
        stds = X.std(axis=0)
        stds[stds == 0] = 1.0
    Z = (X - means) / stds
    return Z, y, means, stds


# Composition attributes that are unambiguously good for a team. A coach-facing
# model must never say "more frontline is worse", so these coefficients are
# constrained to be non-negative; champion-strength and profile-shape features
# (melee mix, damage purity) are left free.
NON_NEGATIVE = {'cc', 'frontline', 'engage', 'peel', 'mobility', 'early', 'late', 'range'}


def fit_logistic(Z, y, l2=L2, bounds_mask=None):
    """L2-penalised logistic regression.

    Solved with L-BFGS-B so individual coefficients can be bounded below by 0
    (`bounds_mask` names the columns that must stay non-negative).
    """
    from scipy.optimize import minimize

    n, d = Z.shape
    A = np.hstack([np.ones((n, 1)), Z])
    bounds = [(None, None)]
    for name in bounds_mask or []:
        bounds.append((0.0, None) if name else (None, None))

    def objective(w):
        z = A @ w
        # stable log-likelihood
        ll = np.sum(np.logaddexp(0, z) - y * z)
        reg = 0.5 * l2 * float(w[1:] @ w[1:])
        grad_z = 1 / (1 + np.exp(-z)) - y
        grad = A.T @ grad_z
        grad[1:] += l2 * w[1:]
        return ll + reg, grad

    result = minimize(objective, np.zeros(d + 1), jac=True, method='L-BFGS-B', bounds=bounds,
                      options={'maxiter': 500})
    return result.x


def fit_logistic_newton(Z, y, l2=L2):
    """Newton-Raphson / IRLS with an L2 penalty on the weights (not the intercept)."""
    n, d = Z.shape
    A = np.hstack([np.ones((n, 1)), Z])
    w = np.zeros(d + 1)
    for _ in range(100):
        z = A @ w
        p = 1.0 / (1.0 + np.exp(-z))
        grad = A.T @ (p - y)
        grad[1:] += l2 * w[1:]
        W = p * (1 - p) + 1e-9
        H = (A * W[:, None]).T @ A
        H[1:, 1:] += l2 * np.eye(d)
        step = np.linalg.solve(H, grad)
        w -= step
        if np.max(np.abs(step)) < 1e-8:
            break
    return w


def metrics(y, p):
    eps = 1e-9
    p = np.clip(p, eps, 1 - eps)
    logloss = float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))
    brier = float(np.mean((p - y) ** 2))
    accuracy = float(np.mean((p >= 0.5) == (y > 0.5)))
    # AUC via rank statistic
    order = np.argsort(p)
    ranks = np.empty_like(order, dtype=float)
    ranks[order] = np.arange(1, len(p) + 1)
    positives = y.sum()
    negatives = len(y) - positives
    auc = float((ranks[y == 1].sum() - positives * (positives + 1) / 2) / (positives * negatives))
    base = float(y.mean())
    return {
        'games': int(len(y)),
        'accuracy': round(accuracy, 4),
        'auc': round(auc, 4),
        'logLoss': round(logloss, 4),
        'brier': round(brier, 4),
        'blueWinRate': round(base, 4),
        'baseLogLoss': round(float(-(base * np.log(base) + (1 - base) * np.log(1 - base))), 4),
    }


def calibration(y, p, bins=5):
    edges = np.linspace(0, 1, bins + 1)
    rows = []
    for i in range(bins):
        mask = (p >= edges[i]) & (p < edges[i + 1] if i < bins - 1 else p <= edges[i + 1])
        if mask.sum() == 0:
            continue
        rows.append({
            'range': f'{edges[i]:.1f}-{edges[i + 1]:.1f}',
            'predicted': round(float(p[mask].mean()), 3),
            'actual': round(float(y[mask].mean()), 3),
            'games': int(mask.sum()),
        })
    return rows


def cross_validate(rows, feature_names, folds=5, l2=L2, seed=7):
    rng = np.random.default_rng(seed)
    order = rng.permutation(len(rows))
    scores = []
    for fold in range(folds):
        test_idx = set(order[fold::folds].tolist())
        train_rows = [r for i, r in enumerate(rows) if i not in test_idx]
        test_rows = [r for i, r in enumerate(rows) if i in test_idx]
        Z, y, means, stds = design(train_rows, feature_names, fit=True)
        Zt, yt, _, _ = design(test_rows, feature_names, means, stds)
        w = fit_logistic(Z, y, l2=l2, bounds_mask=[n in NON_NEGATIVE for n in feature_names])
        pt = 1 / (1 + np.exp(-(np.hstack([np.ones((len(Zt), 1)), Zt]) @ w)))
        scores.append(metrics(yt, pt))
    return {
        'folds': folds,
        'auc': round(float(np.mean([s['auc'] for s in scores])), 4),
        'accuracy': round(float(np.mean([s['accuracy'] for s in scores])), 4),
        'logLoss': round(float(np.mean([s['logLoss'] for s in scores])), 4),
        'brier': round(float(np.mean([s['brier'] for s in scores])), 4),
    }


def main():
    if not os.path.exists(FEATURES):
        sys.exit(f'missing {FEATURES}: run scripts/fetch_grid_data.py then scripts/export_training_features.mjs')

    rows = load_rows(FEATURES)
    feature_names = list(rows[0]['features'].keys())
    train = [r for r in rows if r['season'] == '2025']
    test = [r for r in rows if r['season'] == '2026']
    if len(train) < 100 or len(test) < 50:
        sys.exit(f'train/test split too small: {len(train)}/{len(test)}')

    mask = [name in NON_NEGATIVE for name in feature_names]
    Z_train, y_train, means, stds = design(train, feature_names, fit=True)
    Z_test, y_test, _, _ = design(test, feature_names, means, stds)

    w = fit_logistic(Z_train, y_train, bounds_mask=mask)
    intercept, weights = float(w[0]), w[1:]

    p_train = 1 / (1 + np.exp(-(np.hstack([np.ones((len(Z_train), 1)), Z_train]) @ w)))
    p_test = 1 / (1 + np.exp(-(np.hstack([np.ones((len(Z_test), 1)), Z_test]) @ w)))

    # Also fit on everything for the shipped weights; report the honest
    # out-of-sample numbers from the 2025 -> 2026 split alongside.
    Z_all, y_all, means_all, stds_all = design(rows, feature_names, fit=True)
    w_all = fit_logistic(Z_all, y_all, bounds_mask=mask)

    model = {
        'version': 1,
        'trainedAt': '2026-12-15',
        'source': "GRID official LoL esports data (LCK, LEC, LCS, LTA 2025-2026); features from src/core/composition.js",
        'features': feature_names,
        'intercept': round(float(w_all[0]), 6),
        'weights': {name: round(float(value), 6) for name, value in zip(feature_names, w_all[1:])},
        'means': {name: round(float(value), 6) for name, value in zip(feature_names, means_all)},
        'stds': {name: round(float(value), 6) for name, value in zip(feature_names, stds_all)},
        'metrics': {
            'holdout': metrics(y_test, p_test),
            'train': metrics(y_train, p_train),
            'all': metrics(y_all, 1 / (1 + np.exp(-(np.hstack([np.ones((len(Z_all), 1)), Z_all]) @ w_all)))),
            'crossValidation': cross_validate(rows, feature_names),
            'split': {'trainSeason': '2025', 'testSeason': '2026', 'l2': L2,
                      'priorStrength': int(os.environ.get('PRIOR_STRENGTH', '20'))},
            'calibration': calibration(y_test, p_test),
        },
    }

    with open(OUT, 'w', encoding='utf-8') as handle:
        json.dump(model, handle, ensure_ascii=False, indent=1)

    print(json.dumps({
        'train': model['metrics']['train'],
        'holdout2026': model['metrics']['holdout'],
        'calibration': model['metrics']['calibration'],
        'weights': model['weights'],
    }, indent=1))
    print(f'wrote {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
