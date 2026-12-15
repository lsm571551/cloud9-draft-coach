/**
 * Recommendations: what to do with the pick/ban in front of you.
 *
 * Three signals are combined, and every candidate keeps the numbers that
 * produced its rank so a coach can disagree with the tool:
 *   1. model impact  - how much the pick moves the win probability (winrate.js)
 *   2. opponent fit  - how much the pick hurts/helps the scouted opponent
 *   3. role need     - whether the side still lacks that role
 */

import { pickImpact, draftWinrate } from './winrate.js';

const ROLE_LABELS = { top: 'Top', jungle: 'Jungle', mid: 'Mid', bot: 'Bot', support: 'Support' };

/** Roles a side has not filled yet, based on primary roles of its picks. */
export function missingRoles(picks, registry) {
  const filled = new Set();
  for (const id of picks) {
    const champ = registry.get(id);
    if (!champ) continue;
    filled.add(champ.roles[0]);
  }
  return ['top', 'jungle', 'mid', 'bot', 'support'].filter((role) => !filled.has(role));
}

function roleFits(champ, role) {
  return champ.roles.includes(role);
}

/**
 * @param {object} options
 * @param {{blue: string[], red: string[]}} options.picks current picks
 * @param {'blue'|'red'} options.side side to recommend for
 * @param {import('./registry.js').Registry} options.registry
 * @param {object} [options.prior]
 * @param {object} [options.model]
 * @param {import('./tendency.js').Scouting|null} [options.scouting]
 * @param {string|null} [options.opponentTeam] name of the enemy team
 * @param {Iterable<string>} [options.available] champion ids still draftable
 * @param {number} [options.limit]
 */
export function recommendPicks({
  picks,
  side,
  registry,
  prior = null,
  model = null,
  scouting = null,
  opponentTeam = null,
  available = null,
  limit = 6,
}) {
  const pool = available ? Array.from(available) : registry.ids();
  const ownPicks = picks[side] || [];
  const missing = missingRoles(ownPicks, registry);
  const opponentSide = side === 'blue' ? 'red' : 'blue';
  const opponentPicks = picks[opponentSide] || [];
  const options = { registry, prior, model };

  const candidates = [];
  for (const championId of pool) {
    const champ = registry.get(championId);
    if (!champ) continue;
    const impact = pickImpact(championId, { blue: picks.blue || [], red: picks.red || [] }, side, options);
    const roleMatch = missing.find((role) => roleFits(champ, role)) || null;
    const denial = scouting && opponentTeam ? scouting.championReport(opponentTeam, championId) : null;

    const reasons = [];
    let score = impact.delta * 100;
    reasons.push(`${impact.delta >= 0 ? '+' : ''}${(impact.delta * 100).toFixed(1)} pts win probability`);

    if (roleMatch) {
      score += 1.2;
      reasons.push(`fills missing ${ROLE_LABELS[roleMatch].toLowerCase()}`);
    }
    if (denial && denial.picks > 0) {
      const denies = denial.rate * 100;
      score += denies * 0.12;
      reasons.push(
        `denies ${denial.picks} pick${denial.picks === 1 ? '' : 's'} for ${opponentTeam} (${(denial.rawRate * 100).toFixed(0)}% of ${denial.games} games)`,
      );
    }
    // A champion the opponent themselves ban is a lower-priority denial target.
    if (denial && denial.bans >= 3) {
      score -= 0.4;
      reasons.push(`${opponentTeam} bans it themselves (${denial.bans}x) - likely not their priority`);
    }
    candidates.push({
      championId,
      champion: champ,
      score,
      delta: impact.delta,
      before: impact.before,
      after: impact.after,
      roleMatch,
      opponentPicks: denial ? denial.picks : 0,
      reasons,
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, limit);
}

/**
 * Ban targets: the opponent's most repeatable champions that are still in the pool.
 * Bans are scored by how much they reduce the opponent's expected comfort, using
 * their historical pick rate and first-pick tendency.
 */
export function recommendBans({
  picks,
  side,
  registry,
  scouting = null,
  opponentTeam = null,
  available = null,
  limit = 6,
}) {
  const pool = available ? Array.from(available) : registry.ids();
  const opponentSide = side === 'blue' ? 'red' : 'blue';
  if (!scouting || !opponentTeam) return [];
  const rows = [];
  for (const championId of pool) {
    const report = scouting.championReport(opponentTeam, championId);
    if (!report || report.picks === 0) continue;
    const score = scouting.denialScore(opponentTeam, championId);
    const reasons = [];
    if (report.picks >= 3) {
      reasons.push(
        `${opponentTeam} picks it in ${(report.rawRate * 100).toFixed(0)}% of games (${report.picks}/${report.games})`,
      );
    }
    if (report.firstPicks >= 2) reasons.push(`first-pick ${report.firstPicks} times`);
    if (report.bansAgainst >= 3) reasons.push(`their opponents ban it ${report.bansAgainst}x - known threat`);
    rows.push({ championId, champion: registry.get(championId), score, report, reasons });
  }
  rows.sort((a, b) => b.score - a.score);
  return rows.slice(0, limit);
}

/** Current win probability for both sides (convenience wrapper for the UI). */
export function currentWinrate(picks, options) {
  return draftWinrate(picks, options);
}
