/**
 * One game of a Fearless Draft series.
 *
 * A Draft owns the 30-slot sequence, validates every action against the rules
 * (turn order, duplicate champions, champions locked by earlier games), and
 * keeps an undo/redo history so a coach can correct a misclick mid-draft.
 */

import { DRAFT_SEQUENCE, slotLabel } from './draft-order.js';

export class DraftError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'DraftError';
    this.code = code;
    this.details = details;
  }
}

/** @typedef {import('./draft-order.js').Side} Side */

export class Draft {
  /**
   * @param {object} options
   * @param {string} [options.blueName]
   * @param {string} [options.redName]
   * @param {Iterable<string>} [options.locked] champions unavailable in this game (Fearless)
   * @param {string} [options.id]
   * @param {Map<string, object>} [options.registry] champion id -> champion (for labels)
   */
  constructor({ blueName = 'Blue', redName = 'Red', locked = [], id = null, registry = null } = {}) {
    this.id = id || `g${Math.random().toString(36).slice(2, 8)}`;
    this.blueName = blueName;
    this.redName = redName;
    this.locked = new Set(locked);
    this.registry = registry;
    this.slots = DRAFT_SEQUENCE.map((slot) => ({ ...slot, champion: null }));
    this.winner = null;
    /** @type {{slots: any[], winner: string|null}[]} */
    this.history = [];
    /** @type {{slots: any[], winner: string|null}[]} */
    this.future = [];
  }

  get isComplete() {
    return this.slots.every((slot) => slot.champion !== null);
  }

  /** The slot the next action fills, or null when the draft is complete. */
  get currentSlot() {
    return this.slots.find((slot) => slot.champion === null) || null;
  }

  /** Which side acts next, or null. */
  get currentSide() {
    return this.currentSlot ? this.currentSlot.side : null;
  }

  /** Number of actions already taken. */
  get actionCount() {
    return this.slots.filter((slot) => slot.champion !== null).length;
  }

  /** All champions used in this game (bans + picks). */
  used() {
    const set = new Set();
    for (const slot of this.slots) if (slot.champion) set.add(slot.champion);
    return set;
  }

  /** Champion ids that may still be drafted in this game. */
  available(allChampions = null) {
    const used = this.used();
    const list = allChampions ? Array.from(allChampions) : this.registry ? Array.from(this.registry.keys()) : [];
    return list.filter((id) => !used.has(id) && !this.locked.has(id));
  }

  slotAt(slotNumber) {
    return this.slots[slotNumber - 1] || null;
  }

  /**
   * Why a champion cannot be drafted right now, or null when it can.
   * @returns {{code:string, message:string}|null}
   */
  legality(championId) {
    if (!championId) return { code: 'unknown_champion', message: 'Pick a champion first.' };
    if (this.registry && !this.registry.has(championId)) {
      return { code: 'unknown_champion', message: `Unknown champion: ${championId}` };
    }
    if (this.isComplete) return { code: 'draft_complete', message: 'This draft is already complete.' };
    if (this.locked.has(championId)) {
      const name = this.championName(championId);
      return {
        code: 'fearless_locked',
        message: `${name} was already played earlier in this series (Fearless Draft).`,
      };
    }
    if (this.used().has(championId)) {
      return {
        code: 'already_used',
        message: `${this.championName(championId)} is already banned or picked in this game.`,
      };
    }
    return null;
  }

  championName(championId) {
    const champ = this.registry?.get(championId);
    return champ ? champ.name : championId;
  }

  /**
   * Fill the current slot. Returns the slot that was filled.
   * @param {string} championId
   * @param {{slotNumber?: number}} [options]
   */
  pick(championId, { slotNumber = null } = {}) {
    const target = slotNumber ? this.slotAt(slotNumber) : this.currentSlot;
    if (!target) throw new DraftError('draft_complete', 'This draft is already complete.');
    if (target.champion) {
      throw new DraftError('slot_filled', `${slotLabel(target.slot)} is already filled.`, {
        slotNumber: target.slot,
      });
    }
    if (slotNumber && target.slot !== this.currentSlot?.slot) {
      throw new DraftError(
        'out_of_order',
        `It is ${slotLabel(this.currentSlot.slot)} next; ${slotLabel(target.slot)} comes later.`,
        { expected: this.currentSlot.slot, requested: target.slot },
      );
    }
    const illegal = this.legality(championId);
    if (illegal) throw new DraftError(illegal.code, illegal.message, { championId });

    this.#pushHistory();
    target.champion = championId;
    this.future = [];
    return target;
  }

  /** Undo the last action (also clears its redo entry). */
  undo() {
    const previous = this.history.pop();
    if (!previous) return false;
    this.future.push(this.#snapshot());
    this.#restore(previous);
    return true;
  }

  redo() {
    const next = this.future.pop();
    if (!next) return false;
    this.history.push(this.#snapshot());
    this.#restore(next);
    return true;
  }

  /** Clear one slot, leaving the rest of the draft intact (used to fix a misclick). */
  removeSlot(slotNumber) {
    const slot = this.slotAt(slotNumber);
    if (!slot || !slot.champion) return false;
    this.#pushHistory();
    slot.champion = null;
    this.future = [];
    return true;
  }

  reset() {
    this.#pushHistory();
    for (const slot of this.slots) slot.champion = null;
    this.winner = null;
    this.future = [];
  }

  /** Champions of one side, split by kind. */
  bans(side = null) {
    return this.#collect('ban', side);
  }

  picks(side = null) {
    return this.#collect('pick', side);
  }

  /** Pick order (slot numbers) per side, useful for display. */
  pickOrder(side) {
    return this.slots.filter((s) => s.kind === 'pick' && s.side === side).map((s) => s.champion);
  }

  setWinner(side) {
    if (side !== 'blue' && side !== 'red' && side !== null) {
      throw new DraftError('invalid_winner', `Unknown side: ${side}`);
    }
    this.winner = side;
  }

  /** Which side won, derived from the winner flag. */
  get winnerSide() {
    return this.winner || null;
  }

  /** Progress 0..1, used for the "draft confidence grows" indicator. */
  get progress() {
    return this.actionCount / this.slots.length;
  }

  toJSON() {
    return {
      id: this.id,
      blueName: this.blueName,
      redName: this.redName,
      locked: Array.from(this.locked),
      slots: this.slots.map((slot) => ({ slot: slot.slot, champion: slot.champion })),
      winner: this.winner,
    };
  }

  static fromJSON(state, { registry = null } = {}) {
    const draft = new Draft({
      blueName: state.blueName,
      redName: state.redName,
      locked: state.locked || [],
      id: state.id,
      registry,
    });
    for (const saved of state.slots || []) {
      const slot = draft.slotAt(saved.slot);
      if (slot) slot.champion = saved.champion ?? null;
    }
    draft.winner = state.winner ?? null;
    return draft;
  }

  #collect(kind, side) {
    const list = this.slots
      .filter((s) => s.kind === kind && (!side || s.side === side) && s.champion)
      .map((s) => s.champion);
    if (side) return list;
    return {
      blue: this.slots.filter((s) => s.kind === kind && s.side === 'blue' && s.champion).map((s) => s.champion),
      red: this.slots.filter((s) => s.kind === kind && s.side === 'red' && s.champion).map((s) => s.champion),
    };
  }

  #snapshot() {
    return { slots: this.slots.map((s) => ({ ...s })), winner: this.winner };
  }

  #restore(snapshot) {
    this.slots = snapshot.slots.map((s) => ({ ...s }));
    this.winner = snapshot.winner ?? null;
  }

  #pushHistory() {
    this.history.push(this.#snapshot());
    if (this.history.length > 200) this.history.shift();
  }
}
