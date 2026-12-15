/**
 * Composition analysis: turn two champion lists into coaching features.
 *
 * Every number here is a *heuristic profile* of the champion (see
 * data/profiles.json: cc, engage, peel, frontline, mobility, early, late, damage
 * type) aggregated over a team's five picks. The win-rate model in
 * `winrate.js` is trained on these same features, so the analysis panel and the
 * probability bar can never disagree about what they are describing.
 *
 * Scale reminder: cc / engage / peel / frontline / mobility / early / late are
 * 0-3 per champion and are reported here as a team average on the same 0-3
 * scale, plus a sum for "how much of this does the team have in total".
 */

export const FEATURE_NAMES = Object.freeze([
  'strength', // champion-pool strength (GRID win-rate prior), blue - red
  'strengthTop', // best champion on each side (star power)
  'strengthFloor', // weakest champion on each side (a single bad lane loses games)
  'top', // per-role strength: top lane
  'jungle',
  'mid',
  'bot',
  'support',
  'cc', // crowd control density
  'frontline', // durable bodies that can absorb the first rotation
  'engage', // ability to start a fight on demand
  'peel', // ability to protect the carry
  'mobility', // dash / reposition density
  'early', // early-game power (lane priority, skirmish)
  'late', // late-game scaling
  'melee', // melee share (proxy for front-to-back vs poke comps)
  'range', // average attack range (proxy for poke / siege)
  'purity', // damage-type purity (all-AD or all-AP comps are easier to itemise against)
]);

const ROLE_ORDER = ['top', 'jungle', 'mid', 'bot', 'support'];

/**
 * Assign five picks to the five roles.
 *
 * A heuristic, not a claim about the actual game: champions with fewer listed
 * roles are placed first, so a one-role champion always gets its role and the
 * flexible ones fill what is left. Good enough for a lane-strength feature and
 * for the draft board's role slots, and it is stable given the same picks.
 */
export function assignRoles(championIds, registry) {
  const champs = championIds.map((id) => registry.get(id)).filter(Boolean);
  const assignment = Object.fromEntries(ROLE_ORDER.map((role) => [role, []]));
  const ordered = champs
    .map((champ) => ({ champ, options: champ.roles.length ? champ.roles : ROLE_ORDER }))
    .sort((a, b) => a.options.length - b.options.length || a.champ.id.localeCompare(b.champ.id));
  for (const { champ, options } of ordered) {
    const free = options.find((role) => assignment[role].length === 0);
    if (free) assignment[free].push(champ.id);
    else assignment[ROLE_ORDER.find((role) => assignment[role].length === 0) || 'support'].push(champ.id);
  }
  return assignment;
}

const EMPTY = {
  count: 0,
  cc: 0,
  engage: 0,
  peel: 0,
  frontline: 0,
  mobility: 0,
  early: 0,
  late: 0,
  melee: 0,
  ranged: 0,
  avgRange: 0,
  ad: 0,
  ap: 0,
  hybrid: 0,
  frontlineBodies: 0,
  engageBodies: 0,
  strength: 0,
  tags: {},
};

/** Prior logit for a champion, centred on 0 = even. */
export function championStrength(championId, prior) {
  if (!prior) return 0;
  const entry = prior[championId] || prior.get?.(championId);
  if (!entry) return 0;
  const { picks = 0, wins = 0 } = entry;
  const R = entry.priorStrength ?? 120;
  const p = (wins + R * 0.5) / (picks + R);
  return Math.log(p / (1 - p));
}

/**
 * Aggregate one side's picks.
 * @param {string[]} championIds
 * @param {Map<string, object>} registry
 * @param {object} [prior] champion id -> {picks, wins}
 */
export function teamComposition(championIds, registry, prior = null) {
  const champs = championIds.map((id) => registry.get(id)).filter(Boolean);
  if (!champs.length) return { ...EMPTY, tags: {} };
  const sum = (key) => champs.reduce((total, champ) => total + (champ[key] || 0), 0);
  const tags = {};
  for (const champ of champs) {
    for (const tag of champ.tags) tags[tag] = (tags[tag] || 0) + 1;
  }
  const count = champs.length;
  const ranged = champs.filter((champ) => champ.ranged).length;
  return {
    count,
    cc: sum('cc') / count,
    engage: sum('engage') / count,
    peel: sum('peel') / count,
    frontline: sum('frontline') / count,
    mobility: sum('mobility') / count,
    early: sum('early') / count,
    late: sum('late') / count,
    melee: (count - ranged) / count,
    ranged,
    avgRange: champs.reduce((total, champ) => total + champ.range, 0) / count,
    ad: champs.filter((c) => c.dmg === 'AD').length,
    ap: champs.filter((c) => c.dmg === 'AP').length,
    hybrid: champs.filter((c) => c.dmg === 'HYB').length,
    frontlineBodies: champs.filter((c) => c.frontline >= 2).length,
    engageBodies: champs.filter((c) => c.engage >= 2).length,
    strength: champs.reduce((total, champ) => total + championStrength(champ.id, prior), 0) / count,
    tags,
  };
}

/** Damage-type mix as a 0..1 purity score: 1 = single damage type, 0 = perfectly split. */
export function damagePurity(comp) {
  if (!comp.count) return 0;
  const physical = comp.ad + comp.hybrid * 0.5;
  const magical = comp.ap + comp.hybrid * 0.5;
  return Math.abs(physical - magical) / comp.count;
}

/**
 * Feature vector for the matchup model. Values are blue-minus-red except
 * `strength` (already a difference) — all are 0 when the draft is empty.
 * @returns {{features: Record<string, number>, blue: object, red: object, coverage: number}}
 */
export function matchupFeatures(blueIds, redIds, { registry, prior = null } = {}) {
  const blue = teamComposition(blueIds, registry, prior);
  const red = teamComposition(redIds, registry, prior);
  const denom = 3; // per-champion profile scores are 0-3
  const strengths = (ids) => ids.map((id) => championStrength(id, prior));
  const blueStrengths = strengths(blueIds);
  const redStrengths = strengths(redIds);
  const roleStrength = (ids) => {
    const assignment = assignRoles(ids, registry);
    const byRole = {};
    for (const role of ROLE_ORDER) {
      const idsForRole = assignment[role] || [];
      byRole[role] = idsForRole.length
        ? idsForRole.reduce((sum, id) => sum + championStrength(id, prior), 0) / idsForRole.length
        : 0;
    }
    return byRole;
  };
  const blueRoles = roleStrength(blueIds);
  const redRoles = roleStrength(redIds);
  const features = {
    strength: blue.strength - red.strength,
    strengthTop: (blueStrengths.length ? Math.max(...blueStrengths) : 0) -
      (redStrengths.length ? Math.max(...redStrengths) : 0),
    strengthFloor: (blueStrengths.length ? Math.min(...blueStrengths) : 0) -
      (redStrengths.length ? Math.min(...redStrengths) : 0),
    top: blueRoles.top - redRoles.top,
    jungle: blueRoles.jungle - redRoles.jungle,
    mid: blueRoles.mid - redRoles.mid,
    bot: blueRoles.bot - redRoles.bot,
    support: blueRoles.support - redRoles.support,
    cc: (blue.cc - red.cc) / denom,
    frontline: (blue.frontline - red.frontline) / denom,
    engage: (blue.engage - red.engage) / denom,
    peel: (blue.peel - red.peel) / denom,
    mobility: (blue.mobility - red.mobility) / denom,
    early: (blue.early - red.early) / denom,
    late: (blue.late - red.late) / denom,
    melee: blue.melee - red.melee,
    range: (blue.avgRange - red.avgRange) / 300,
    purity: damagePurity(blue) - damagePurity(red),
  };
  const coverage = Math.min(blue.count, red.count) / 5;
  return { features, blue, red, coverage };
}

/**
 * Who to fight with: short coaching sentences derived from the composition.
 * These are explanations of the heuristics, not model output.
 */
export function compositionNotes(comp, opponent) {
  const notes = [];
  if (!comp.count) return notes;
  if (comp.frontlineBodies === 0) {
    notes.push({ tone: 'warn', text: 'No real frontline: fights must be won with range or pick-offs.' });
  } else if (comp.frontlineBodies >= 2) {
    notes.push({ tone: 'good', text: `${comp.frontlineBodies} frontline champions — good for front-to-back fights.` });
  }
  if (comp.engageBodies === 0) {
    notes.push({ tone: 'warn', text: 'No reliable engage: you need a pick or a Baron/Dragon setup to start fights.' });
  }
  if (damagePurity(comp) > 0.6) {
    notes.push({ tone: 'warn', text: 'Damage is one-dimensional — expect early defensive items from the opponent.' });
  }
  if (comp.cc - opponent.cc > 0.5) {
    notes.push({ tone: 'good', text: 'CC advantage: you can chain fights and punish mispositioning.' });
  } else if (opponent.cc - comp.cc > 0.5) {
    notes.push({ tone: 'warn', text: 'Opponent has the CC advantage: consider Cleanse / Mercury treads.' });
  }
  if (comp.early - opponent.early > 0.5 && comp.late - opponent.late <= 0) {
    notes.push({ tone: 'good', text: 'Early-game window: force objectives before their scaling comes online.' });
  } else if (comp.late - opponent.late > 0.5) {
    notes.push({ tone: 'good', text: 'Scaling advantage: trading objectives for time is in your favour.' });
  }
  if (comp.mobility - opponent.mobility > 0.6) {
    notes.push({ tone: 'good', text: 'Mobility advantage: side lanes and flanks are available.' });
  }
  return notes;
}
