/**
 * A best-of-N series with Fearless Draft.
 *
 * Fearless Draft (used across LCK / LEC / LCS / LTA since 2025) removes every
 * champion that was *played* in an earlier game of the series from the pool for
 * the rest of the series. That is what makes Game 3 of a Bo3 and Game 5 of a Bo5
 * so different from Game 1: by the last game up to 40 champions are gone.
 *
 * This module owns the series-level rules so the UI never has to reason about
 * them:
 *   - the shrinking champion pool per game,
 *   - when a new game may start (only after the previous game is complete),
 *   - series score and the point at which the series is decided,
 *   - a serialisable snapshot for saving/sharing.
 */

import { Draft, DraftError } from './draft.js';

export const FORMATS = Object.freeze({
  Bo1: { games: 1, winsNeeded: 1, label: 'Best of 1' },
  Bo3: { games: 3, winsNeeded: 2, label: 'Best of 3' },
  Bo5: { games: 5, winsNeeded: 3, label: 'Best of 5' },
});

export class Series {
  /**
   * @param {object} options
   * @param {string} [options.blueName]
   * @param {string} [options.redName]
   * @param {'Bo1'|'Bo3'|'Bo5'} [options.format]
   * @param {boolean} [options.fearless]
   * @param {Map<string, object>} [options.registry]
   */
  constructor({ blueName = 'Cloud9 Kia', redName = 'Opponent', format = 'Bo3', fearless = true, registry = null, id = null } = {}) {
    if (!FORMATS[format]) throw new RangeError(`unknown format: ${format}`);
    this.id = id || `series-${Math.random().toString(36).slice(2, 9)}`;
    this.blueName = blueName;
    this.redName = redName;
    this.format = format;
    this.fearless = fearless;
    this.registry = registry;
    this.notes = '';
    this.createdAt = new Date().toISOString();
    this.games = [this.#newDraft(0)];
  }

  get formatInfo() {
    return FORMATS[this.format];
  }

  get currentGameIndex() {
    return this.games.length - 1;
  }

  get currentGame() {
    return this.games[this.currentGameIndex];
  }

  /** Champions removed from the pool for the given game (0-based index). */
  lockedForGame(index) {
    if (!this.fearless || index <= 0) return new Set();
    const locked = new Set();
    for (let i = 0; i < index && i < this.games.length; i += 1) {
      const picks = this.games[i].picks();
      for (const champ of picks.blue) locked.add(champ);
      for (const champ of picks.red) locked.add(champ);
    }
    return locked;
  }

  /** How many champions are unavailable because of earlier games. */
  fearlessCount(index = this.currentGameIndex) {
    return this.lockedForGame(index).size;
  }

  /** Pool size left for a game of 173 champions (used by the UI legend). */
  remainingPoolSize(index = this.currentGameIndex, totalChampions = null) {
    const total = totalChampions ?? (this.registry ? this.registry.size : 0);
    if (!total) return null;
    return total - this.lockedForGame(index).size - this.games[index].used().size;
  }

  score() {
    const score = { blue: 0, red: 0 };
    for (const game of this.games) {
      if (game.winner === 'blue') score.blue += 1;
      if (game.winner === 'red') score.red += 1;
    }
    return score;
  }

  /** Which side has won the series, or null while it is running. */
  winner() {
    const score = this.score();
    const { winsNeeded } = this.formatInfo;
    if (score.blue >= winsNeeded) return 'blue';
    if (score.red >= winsNeeded) return 'red';
    return null;
  }

  get isDecided() {
    return this.winner() !== null;
  }

  /** True when every game in the format has been played. */
  get isFullyPlayed() {
    return this.games.length === this.formatInfo.games && this.games.every((g) => g.isComplete && g.winner);
  }

  /** A new game can start when the current one is complete, a winner is set and the series is not decided. */
  canStartNextGame() {
    const game = this.currentGame;
    return (
      this.games.length < this.formatInfo.games &&
      game.isComplete &&
      Boolean(game.winner) &&
      !this.isDecided
    );
  }

  /** Start the next game, applying the Fearless pool of the games already played. */
  startNextGame() {
    if (this.games.length >= this.formatInfo.games) {
      throw new DraftError('series_complete', `${this.formatInfo.label} already has all its games.`);
    }
    if (!this.currentGame.isComplete) {
      throw new DraftError('game_incomplete', 'Finish the current draft before starting the next game.');
    }
    if (!this.currentGame.winner) {
      throw new DraftError('winner_missing', 'Record the winner of this game first.');
    }
    if (this.isDecided) {
      throw new DraftError('series_decided', 'The series is already decided.');
    }
    const index = this.games.length;
    const game = this.#newDraft(index);
    this.games.push(game);
    return game;
  }

  /**
   * Record the winner of the current game. The side defaults to the side with
   * the stronger draft only if asked; coaches always confirm explicitly.
   */
  setGameWinner(side, gameIndex = this.currentGameIndex) {
    const game = this.games[gameIndex];
    if (!game) throw new RangeError(`no game ${gameIndex}`);
    if (!game.isComplete) {
      throw new DraftError('game_incomplete', 'A winner can only be recorded after all 20 picks and 10 bans.');
    }
    game.setWinner(side);
    return game;
  }

  /** Champion -> game numbers in which it was played (Fearless history). */
  championHistory() {
    const history = new Map();
    this.games.forEach((game, index) => {
      const picks = game.picks();
      for (const champ of picks.blue.concat(picks.red)) {
        if (!history.has(champ)) history.set(champ, []);
        history.get(champ).push(index + 1);
      }
    });
    return history;
  }

  /** Every champion played so far in the series (for the Fearless panel). */
  playedChampions() {
    return Array.from(this.championHistory().keys());
  }

  toJSON() {
    return {
      version: 1,
      id: this.id,
      blueName: this.blueName,
      redName: this.redName,
      format: this.format,
      fearless: this.fearless,
      notes: this.notes,
      createdAt: this.createdAt,
      games: this.games.map((game) => game.toJSON()),
    };
  }

  static fromJSON(state, { registry = null } = {}) {
    const series = new Series({
      blueName: state.blueName,
      redName: state.redName,
      format: state.format,
      fearless: state.fearless !== false,
      registry,
      id: state.id,
    });
    series.notes = state.notes || '';
    series.createdAt = state.createdAt || series.createdAt;
    const games = (state.games || []).map((g) => Draft.fromJSON(g, { registry }));
    if (games.length) series.games = games;
    return series;
  }

  #newDraft(index) {
    return new Draft({
      blueName: this.blueName,
      redName: this.redName,
      locked: this.lockedForGame(index),
      registry: this.registry,
      id: `${this.id}-g${index + 1}`,
    });
  }
}
