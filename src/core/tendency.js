/**
 * Scouting: turn a team's historical pick/ban counts into coach-readable
 * tendencies with sample sizes and confidence.
 *
 * Data comes from `data/team-tendencies.json` — aggregate counts derived from
 * the official GRID LoL match data (LCK / LEC / LCS / LTA, 2025-2026). Every
 * insight carries the number of games it rests on, because a 3-game sample and
 * a 140-game sample must not look the same to a coach.
 *
 * Smoothing: rates are shrunk toward the league baseline with a Beta prior of
 * k=6 games, so a champion picked twice is not reported as a 100% tendency.
 */

export const SMOOTHING = 6;

export const confidenceFor = (games) => {
  if (games >= 60) return 'high';
  if (games >= 25) return 'medium';
  return 'low';
};

export const pct = (value, digits = 0) => `${(value * 100).toFixed(digits)}%`;

export function smoothedRate(count, n, prior, k = SMOOTHING) {
  const safePrior = Number.isFinite(prior) ? prior : 0;
  return (count + k * safePrior) / (n + k);
}

export class Scouting {
  /**
   * @param {{baseline: {picks: Record<string,number>, wins: Record<string,number>, games: number}, teams: Record<string, object>}} dataset
   * @param {{nameOf?: (championId: string) => string}} [options] display-name resolver,
   *   used in the sentence-form summaries (the UI passes the champion registry).
   */
  constructor(dataset, { nameOf = (id) => id } = {}) {
    this.dataset = dataset;
    this.nameOf = nameOf;
    this.baseline = dataset.baseline;
    this.teams = dataset.teams;
  }

  has(teamName) {
    return Object.prototype.hasOwnProperty.call(this.teams, teamName);
  }

  teamNames() {
    return Object.keys(this.teams).sort((a, b) => this.teams[b].games - this.teams[a].games);
  }

  get(teamName) {
    return this.teams[teamName] || null;
  }

  /** League-wide pick rate of a champion (picks per team-game). */
  baselineRate(championId) {
    const picks = this.baseline.picks[championId] || 0;
    const games = this.baseline.games || 1;
    return picks / (2 * games); // two teams per game, so per team-game
  }

  baselineWinRate(championId) {
    const picks = this.baseline.picks[championId] || 0;
    const wins = this.baseline.wins[championId] || 0;
    return smoothedRate(wins, picks, 0.5, 40);
  }

  /**
   * Everything we know about one champion for one team.
   * @returns {null|object}
   */
  championReport(teamName, championId) {
    const team = this.get(teamName);
    if (!team) return null;
    const games = team.games || 0;
    const picks = team.picks[championId] || 0;
    const wins = team.pickWins[championId] || 0;
    const bans = team.bans[championId] || 0;
    const bansAgainst = team.bansAgainst[championId] || 0;
    const firstPicks = team.firstPicks[championId] || 0;
    const g1 = team.gameOrder?.['1']?.[championId] || 0;
    const g2 = team.gameOrder?.['2']?.[championId] || 0;
    const g3 = team.gameOrder?.['3+']?.[championId] || 0;
    const base = this.baselineRate(championId);
    const rate = smoothedRate(picks, games, base);
    return {
      championId,
      team: teamName,
      games,
      picks,
      wins,
      winsLosses: `${wins}-${picks - wins}`,
      rate,
      rawRate: games ? picks / games : 0,
      baselineRate: base,
      lift: base > 0 ? rate / base : picks > 0 ? 2 : 1,
      winRate: smoothedRate(wins, picks, this.baselineWinRate(championId)),
      bans,
      banRate: smoothedRate(bans, games, 0),
      bansAgainst,
      bansAgainstRate: smoothedRate(bansAgainst, games, 0),
      firstPicks,
      firstPickRate: picks ? firstPicks / picks : 0,
      gameOrder: { g1, g2, g3 },
      confidence: confidenceFor(games),
    };
  }

  /** Champions this team drafts far more often than the league. */
  signaturePicks(teamName, { minPicks = 3, limit = 6 } = {}) {
    const team = this.get(teamName);
    if (!team) return [];
    return Object.keys(team.picks)
      .map((id) => this.championReport(teamName, id))
      .filter((row) => row.picks >= minPicks && row.lift > 1.15)
      .sort((a, b) => b.lift * Math.log1p(b.picks) - a.lift * Math.log1p(a.picks))
      .slice(0, limit);
  }

  /** Champions this team bans most (their read on the meta). */
  banTargets(teamName, { minBans = 4, limit = 6 } = {}) {
    const team = this.get(teamName);
    if (!team) return [];
    return Object.keys(team.bans)
      .map((id) => this.championReport(teamName, id))
      .filter((row) => row.bans >= minBans)
      .sort((a, b) => b.bans - a.bans)
      .slice(0, limit);
  }

  /** Champions the team rarely bans, i.e. what an opponent can usually take. */
  leftOpen(teamName, { minPicks = 3, limit = 6 } = {}) {
    const team = this.get(teamName);
    if (!team) return [];
    return Object.keys(team.picks)
      .map((id) => this.championReport(teamName, id))
      .filter((row) => row.bansAgainstRate < 0.12 && row.picks >= minPicks)
      .sort((a, b) => b.rate - a.rate)
      .slice(0, limit);
  }

  /**
   * What Fearless Draft does to this team's pool.
   * Compares the picks they make in Game 1 with Game 3 and later, where their
   * comfort champions have usually been consumed.
   */
  fearlessShift(teamName) {
    const team = this.get(teamName);
    if (!team) return null;
    const total = (bucket) =>
      Object.values(team.gameOrder?.[bucket] || {}).reduce((sum, n) => sum + n, 0);
    const g1Total = total('1');
    const g3Total = total('3+');
    const champs = new Set([
      ...Object.keys(team.gameOrder?.['1'] || {}),
      ...Object.keys(team.gameOrder?.['3+'] || {}),
    ]);
    const rows = [];
    for (const id of champs) {
      const g1 = team.gameOrder?.['1']?.[id] || 0;
      const g3 = team.gameOrder?.['3+']?.[id] || 0;
      if (g1 + g3 < 3) continue;
      const g1Rate = smoothedRate(g1, g1Total, 0.05, 3);
      const g3Rate = smoothedRate(g3, g3Total, 0.05, 3);
      rows.push({ championId: id, g1, g3, g1Rate, g3Rate, delta: g3Rate - g1Rate });
    }
    rows.sort((a, b) => a.delta - b.delta);
    const drops = rows.filter((r) => r.delta < -0.03).slice(0, 4);
    const rises = rows.slice().reverse().filter((r) => r.delta > 0.03).slice(0, 4);
    return {
      team: teamName,
      gamesWithGame1: g1Total / 5,
      gamesWithGame3: g3Total / 5,
      drops,
      rises,
      summary: drops.length
        ? `${teamName} leans on ${drops.length} comfort pick${drops.length > 1 ? 's' : ''} in Game 1 that mostly disappear in Game 3+ (${drops
            .map((d) => `${this.nameOf(d.championId)}: ${d.g1}→${d.g3}`)
            .join(', ')}).`
        : `${teamName}'s Game 1 and Game 3+ pools look similar in this sample.`,
    };
  }

  /** Blue/red record and first-pick habits. */
  sideProfile(teamName) {
    const team = this.get(teamName);
    if (!team) return null;
    const blue = team.side?.blue || 0;
    const red = team.side?.red || 0;
    const firstPicks = Object.entries(team.firstPicks || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => ({ championId: id, count, rate: blue + red ? count / (blue + red) : 0 }));
    return {
      blue,
      red,
      blueWinRate: blue ? (team.sideWins?.blue || 0) / blue : 0,
      redWinRate: red ? (team.sideWins?.red || 0) / red : 0,
      firstPicks,
      confidence: confidenceFor(team.games || 0),
    };
  }

  /**
   * The full scouting card for a team, ready to render.
   * Each insight keeps its sample size so the UI can show "12 of 34 games".
   */
  report(teamName, { limit = 5 } = {}) {
    const team = this.get(teamName);
    if (!team) return null;
    return {
      team: teamName,
      games: team.games,
      series: team.series,
      wins: team.wins,
      winRate: team.games ? team.wins / team.games : 0,
      confidence: confidenceFor(team.games),
      signaturePicks: this.signaturePicks(teamName, { limit }),
      banTargets: this.banTargets(teamName, { limit }),
      leftOpen: this.leftOpen(teamName, { limit }),
      fearless: this.fearlessShift(teamName),
      side: this.sideProfile(teamName),
      events: team.events || [],
    };
  }

  /** How much of this team's historical pool the given champions represent. */
  draftFit(teamName, championIds) {
    if (!championIds?.length) return { score: 0, rows: [] };
    const rows = championIds
      .map((id) => this.championReport(teamName, id))
      .filter(Boolean)
      .map((row) => ({ ...row, weight: Math.min(1, row.rate / Math.max(row.baselineRate, 0.05)) }));
    const score = rows.reduce((sum, row) => sum + row.weight, 0) / championIds.length;
    return { score, rows };
  }

  /**
   * Ban recommendation signal: champions the opponent actually plays and that
   * their opponents let through most often.
   */
  denialScore(teamName, championId) {
    const row = this.championReport(teamName, championId);
    if (!row) return 0;
    return row.rate * 1.6 + row.firstPickRate * 0.6 + (1 - row.bansAgainstRate) * 0.2;
  }
}
