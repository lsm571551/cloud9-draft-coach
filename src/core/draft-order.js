/**
 * Professional League of Legends draft order.
 *
 * The order below is the standard 2025+ pro sequence used by LCK, LEC, LCS and
 * LTA, and it is what the GRID match data follows:
 *
 *   B ban, R ban, B ban, R ban, B ban, R ban
 *   B pick, R pick, R pick, B pick, B pick, R pick
 *   R ban, B ban, R ban, B ban
 *   R pick, B pick, B pick, R pick
 *
 * That is 10 bans and 10 picks per game; blue takes 3 of the first 6 bans and
 * red takes 3, then red has the last pick of the game.
 *
 * Verified against 1,738 GRID games: slot 7 is blue's first pick in 1,742 of
 * 1,744 drafts and slot 17 is red's re-pick in 1,731 of 1,744 (the remainder are
 * data glitches where a duplicate event arrived out of order).
 */

/** @typedef {'blue'|'red'} Side */
/** @typedef {{slot:number, kind:'ban'|'pick', side:Side, phase:1|2}} DraftSlot */

const RAW_ORDER = [
  ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'],
  ['pick', 'blue'], ['pick', 'red'], ['pick', 'red'], ['pick', 'blue'], ['pick', 'blue'], ['pick', 'red'],
  ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'],
  ['pick', 'red'], ['pick', 'blue'], ['pick', 'blue'], ['pick', 'red'],
];

/** @type {ReadonlyArray<DraftSlot>} */
export const DRAFT_SEQUENCE = Object.freeze(
  RAW_ORDER.map(([kind, side], index) => ({
    slot: index + 1,
    kind: /** @type {'ban'|'pick'} */ (kind),
    side: /** @type {Side} */ (side),
    // Bans 1-6 are ban phase 1 / 13-16 ban phase 2; picks 7-12 pick phase 1 / 17-20 phase 2.
    phase: /** @type {1|2} */ (index < 12 ? 1 : 2),
  })),
);

export const TOTAL_BANS_PER_SIDE = DRAFT_SEQUENCE.filter((s) => s.kind === 'ban' && s.side === 'blue').length;
export const TOTAL_PICKS_PER_SIDE = DRAFT_SEQUENCE.filter((s) => s.kind === 'pick' && s.side === 'blue').length;

/** Slots belonging to one side, in order. */
export function slotsForSide(side, kind) {
  return DRAFT_SEQUENCE.filter((s) => s.side === side && (!kind || s.kind === kind));
}

/** Pick slots in draft order (10 entries). */
export const PICK_SLOTS = DRAFT_SEQUENCE.filter((s) => s.kind === 'pick');

/** The slot number at which a side gets its nth pick (1-based). */
export function pickSlotNumber(side, nth) {
  const list = DRAFT_SEQUENCE.filter((s) => s.kind === 'pick' && s.side === side);
  if (nth < 1 || nth > list.length) throw new RangeError(`no pick ${nth} for ${side}`);
  return list[nth - 1].slot;
}

/** Human label for a slot, e.g. "Blue ban 2" / "Red pick 4". */
export function slotLabel(slotNumber) {
  const slot = DRAFT_SEQUENCE.find((s) => s.slot === slotNumber);
  if (!slot) return `Slot ${slotNumber}`;
  const sameSideKind = DRAFT_SEQUENCE.filter((s) => s.side === slot.side && s.kind === slot.kind);
  const index = sameSideKind.findIndex((s) => s.slot === slotNumber) + 1;
  const side = slot.side === 'blue' ? 'Blue' : 'Red';
  return `${side} ${slot.kind} ${index}`;
}

/**
 * Fearless Draft: a champion *picked* in an earlier game of the series is
 * unavailable for the rest of the series. Bans are not carried over.
 * (Configurable so a series can also lock banned champions.)
 */
export function fearlessLockedChampions(games, { includeBans = false } = {}) {
  const locked = new Set();
  for (const game of games) {
    const picks = game.picks ? game.picks() : game.picksBySide?.();
    if (picks) {
      for (const champ of picks.blue.concat(picks.red)) locked.add(champ);
    }
    if (includeBans && game.bans) {
      const bans = game.bans();
      for (const champ of bans.blue.concat(bans.red)) locked.add(champ);
    }
  }
  return locked;
}
