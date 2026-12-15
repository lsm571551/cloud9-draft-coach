/**
 * DraftCoach UI bootstrap.
 *
 * Everything the app knows about the game rules, scouting data and win-rate
 * model lives in `src/core/*` and `src/data/*`; this file only renders that
 * state and forwards user actions back into it.
 */

import { Registry, ROLES, initials } from './core/registry.js';
import { CHAMPIONS } from './data/champions.js';
import { CHAMPION_STATS, CHAMPION_STATS_META, TENDENCY_DATA } from './data/analytics.js';
import { MODEL } from './data/model.js';
import { DRAFT_SEQUENCE, slotLabel } from './core/draft-order.js';
import { Draft, DraftError } from './core/draft.js';
import { Series, FORMATS } from './core/series.js';
import { assignRoles, compositionNotes, matchupFeatures, teamComposition } from './core/composition.js';
import { confidenceLabel, draftWinrate, explainText, predict } from './core/winrate.js';
import { Scouting, pct } from './core/tendency.js';
import { missingRoles, recommendBans, recommendPicks } from './core/recommend.js';
import { decodeSeries, encodeSeries, ShareError } from './core/share.js';
import { DEMO, normalizeName } from './ui/demo.js';

const STORAGE_KEY = 'draftcoach.series.v1';
const ACTION_SECONDS = 30;

const registry = new Registry(CHAMPIONS);
const scouting = new Scouting(TENDENCY_DATA, { nameOf: (id) => registry.name(id) });

/** Champion id -> {picks, wins} win-rate prior from the GRID aggregates. */
const prior = {};
for (const [key, stats] of Object.entries(CHAMPION_STATS)) {
  // Keys are Data Dragon ids; fall back to a name lookup for older data files.
  const champ = registry.get(key) || registry.byName.get(key.toLowerCase());
  if (champ) prior[champ.id] = { picks: stats.picks, wins: stats.wins };
}

const app = {
  series: null,
  viewIndex: 0,
  tab: 'pool',
  search: '',
  role: '',
  scoutTeam: null,
  timer: ACTION_SECONDS,
  timerHandle: null,
  demoTimer: null,
  demoQueue: null,
  demoIndex: 0,
  lastSave: null,
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

/* ------------------------------------------------------------------ helpers */

function iconEl(champion, className = '') {
  const wrapper = document.createElement('span');
  if (!champion) {
    const fallback = document.createElement('div');
    fallback.className = 'fallback';
    fallback.textContent = '??';
    wrapper.appendChild(fallback);
    return wrapper;
  }
  wrapper.className = className;
  const img = document.createElement('img');
  img.loading = 'lazy';
  img.decoding = 'async';
  img.alt = champion.name;
  img.src = registry.imageUrl(champion.id);
  img.addEventListener('error', () => {
    const fallback = document.createElement('div');
    fallback.className = 'fallback';
    fallback.textContent = initials(champion.name);
    img.replaceWith(fallback);
  }, { once: true });
  wrapper.appendChild(img);
  return wrapper;
}

function div(className, text) {
  const node = document.createElement('div');
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

let toastHandle = null;
function toast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastHandle);
  toastHandle = setTimeout(() => { node.hidden = true; }, 2400);
}

function champName(championId) {
  return registry.get(championId)?.name || championId;
}

function sideLabel(side) {
  return side === 'blue' ? 'Blue' : 'Red';
}

/* -------------------------------------------------------------------- state */

function newSeries({ blueName, redName, format, fearless }) {
  return new Series({ blueName, redName, format, fearless, registry });
}

function viewedGame() {
  return app.series.games[app.viewIndex] || app.series.currentGame;
}

function isViewingLatest() {
  return app.viewIndex === app.series.currentGameIndex;
}

function viewedPicks() {
  const game = viewedGame();
  return game.picks();
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(app.series.toJSON()));
    app.lastSave = new Date();
    const node = $('#save-state');
    if (node) node.textContent = `saved ${app.lastSave.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } catch (error) {
    console.warn('save failed', error);
  }
}

function restoreState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const json = JSON.parse(raw);
    return Series.fromJSON(json, { registry });
  } catch (error) {
    console.warn('restore failed', error);
    return null;
  }
}

/* ------------------------------------------------------------------ actions */

function applyChampion(championId) {
  if (!isViewingLatest()) {
    toast('Viewing an earlier game — switch to the current game to draft.');
    return;
  }
  const game = app.series.currentGame;
  try {
    game.pick(championId);
    app.timer = ACTION_SECONDS;
    saveState();
    renderAll();
    if (game.isComplete) {
      toast('Draft complete — record the winner to start the next game.');
    }
  } catch (error) {
    if (error instanceof DraftError) toast(error.message);
    else throw error;
  }
}

function removeSlot(slotNumber) {
  if (!isViewingLatest()) return;
  const game = app.series.currentGame;
  const slot = game.slotAt(slotNumber);
  if (!slot || !slot.champion) return;
  const champion = slot.champion;
  game.removeSlot(slotNumber);
  app.timer = ACTION_SECONDS;
  saveState();
  renderAll();
  toast(`${champName(champion)} removed from ${slotLabel(slotNumber)}.`);
}

function undo() {
  const game = app.series.currentGame;
  if (game.undo()) {
    saveState();
    renderAll();
  } else {
    toast('Nothing to undo.');
  }
}

function redo() {
  const game = app.series.currentGame;
  if (game.redo()) {
    saveState();
    renderAll();
  } else {
    toast('Nothing to redo.');
  }
}

function recordWinner(side) {
  const game = app.series.games[app.viewIndex];
  try {
    app.series.setGameWinner(side, app.viewIndex);
    saveState();
    renderAll();
    toast(`${sideLabel(side)} win recorded for Game ${app.viewIndex + 1}.`);
  } catch (error) {
    toast(error.message);
  }
}

function startNextGame() {
  try {
    app.series.startNextGame();
    app.viewIndex = app.series.currentGameIndex;
    app.timer = ACTION_SECONDS;
    saveState();
    renderAll();
  } catch (error) {
    toast(error.message);
  }
}

/* ----------------------------------------------------------------- rendering */

function renderAll() {
  renderSetup();
  renderScore();
  renderGameTabs();
  renderBoard();
  renderTurn();
  renderWinrate();
  renderPool();
  renderCoach();
  renderScout();
  renderModel();
  renderFearless();
  renderNotes();
}

function renderSetup() {
  $('#blue-name').value = app.series.blueName;
  $('#red-name').value = app.series.redName;
  $('#format').value = app.series.format;
  $('#fearless').checked = app.series.fearless;
  $('#blue-head-name').textContent = app.series.blueName;
  $('#red-head-name').textContent = app.series.redName;
  $('#score-blue-name').textContent = app.series.blueName;
  $('#score-red-name').textContent = app.series.redName;
}

function renderScore() {
  const score = app.series.score();
  $('#score-blue').textContent = score.blue;
  $('#score-red').textContent = score.red;
  const winner = app.series.winner();
  const node = $('#save-state');
  if (winner) {
    node.textContent = `${sideLabel(winner)} win the series`;
  } else if (app.lastSave) {
    node.textContent = `saved ${app.lastSave.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }
}

function renderGameTabs() {
  const holder = $('#game-tabs');
  holder.replaceChildren();
  app.series.games.forEach((game, index) => {
    const button = document.createElement('button');
    button.className = 'game-tab' + (index === app.viewIndex ? ' active' : '') + (game.winner ? ' decided' : '');
    button.textContent = `G${index + 1}`;
    button.title = game.winner ? `${sideLabel(game.winner)} won Game ${index + 1}` : `Game ${index + 1}`;
    button.addEventListener('click', () => {
      app.viewIndex = index;
      renderAll();
    });
    holder.appendChild(button);
  });

  // Winner controls for the viewed game.
  let controls = $('#winner-controls');
  if (!controls) {
    controls = div('winner-controls');
    controls.id = 'winner-controls';
    $('.score-middle').appendChild(controls);
  }
  controls.replaceChildren();
  const game = viewedGame();
  if (game.isComplete && !game.winner) {
    const blue = document.createElement('button');
    blue.className = 'btn small primary';
    blue.textContent = `Blue won G${app.viewIndex + 1}`;
    blue.addEventListener('click', () => recordWinner('blue'));
    const red = document.createElement('button');
    red.className = 'btn small primary';
    red.textContent = `Red won G${app.viewIndex + 1}`;
    red.addEventListener('click', () => recordWinner('red'));
    controls.append(blue, red);
  } else if (game.winner) {
    const label = div('muted', `Game ${app.viewIndex + 1}: ${sideLabel(game.winner)} win`);
    controls.appendChild(label);
  }

  const next = $('#next-game');
  next.hidden = !(app.series.canStartNextGame() && isViewingLatest());
  next.textContent = `Start Game ${app.series.games.length + 1} →`;
}

function slotElement({ side, kind, index, slotNumber, championId }) {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = `slot ${kind}` + (championId ? ' filled' : '');
  const isCurrent = isViewingLatest() && app.series.currentGame.currentSlot?.slot === slotNumber;
  if (isCurrent) node.classList.add('current');
  node.dataset.slot = String(slotNumber);
  if (championId) {
    const champ = registry.get(championId);
    node.append(iconEl(champ));
    if (kind === 'pick') {
      const role = ROLES.find((r) => r.id === (node.dataset.role || ''));
      const info = div('slot-info');
      info.append(div('slot-role', role ? role.label : 'Pick'), div('slot-name', champ.name));
      node.append(info);
    }
    node.title = `${champ.name} · ${slotLabel(slotNumber)} (click to remove)`;
    node.addEventListener('click', () => removeSlot(slotNumber));
  } else {
    if (kind === 'pick') {
      const role = ROLES.find((r) => r.id === node.dataset.role);
      const info = div('slot-info');
      info.append(div('slot-role', role ? role.label : 'Pick'), div('slot-name', '—'));
      node.append(info);
    } else {
      node.append(div('slot-index', `B${index ?? ''}`));
    }
    node.title = `${slotLabel(slotNumber)} — empty`;
    node.addEventListener('click', () => {
      $('#champ-search').focus();
      if (isCurrent) toast('Pick a champion from the pool below.');
    });
  }
  return node;
}

function renderBoard() {
  const game = viewedGame();
  for (const side of ['blue', 'red']) {
    const banHolder = $(`#bans-${side}`);
    banHolder.replaceChildren();
    const banSlots = DRAFT_SEQUENCE.filter((s) => s.side === side && s.kind === 'ban');
    banSlots.forEach((slot, banIndex) => {
      const championId = game.slotAt(slot.slot)?.champion || null;
      banHolder.appendChild(slotElement({ side, kind: 'ban', index: banIndex + 1, slotNumber: slot.slot, championId }));
    });

    const pickHolder = $(`#picks-${side}`);
    pickHolder.replaceChildren();
    const picks = game.picks(side);
    const assignment = assignRoles(picks, registry);
    const byRole = {};
    for (const [role, ids] of Object.entries(assignment)) if (ids.length) byRole[role] = ids[0];
    const pickSlots = DRAFT_SEQUENCE.filter((s) => s.side === side && s.kind === 'pick');
    ROLES.forEach((role, index) => {
      const championId = byRole[role.id] || null;
      const slotNumber = championId
        ? game.slots.find((s) => s.side === side && s.kind === 'pick' && s.champion === championId)?.slot
        : pickSlots[index]?.slot;
      const node = slotElement({ side, kind: 'pick', slotNumber, championId });
      node.dataset.role = role.id;
      const roleNode = node.querySelector('.slot-role');
      if (roleNode) roleNode.textContent = role.label;
      pickHolder.appendChild(node);
    });

    const remaining = game.available(registry.ids()).length;
    $(`#${side}-pool`).textContent = `${game.picks(side).length}/5 picked · ${remaining} champions left`;
  }
}

function renderTurn() {
  const game = viewedGame();
  const sideNode = $('#turn-side');
  const actionNode = $('#turn-action');
  const progress = $('#draft-progress');
  if (!isViewingLatest()) {
    sideNode.textContent = `G${app.viewIndex + 1}`;
    sideNode.className = 'turn-side';
    actionNode.textContent = 'viewing an earlier game (read-only)';
  } else if (!game.currentSlot) {
    sideNode.textContent = 'DONE';
    sideNode.className = 'turn-side';
    actionNode.textContent = 'draft complete — record the winner';
  } else {
    const slot = game.currentSlot;
    const sameKind = DRAFT_SEQUENCE.filter((s) => s.side === slot.side && s.kind === slot.kind);
    const index = sameKind.findIndex((s) => s.slot === slot.slot) + 1;
    sideNode.textContent = sideLabel(slot.side).toUpperCase();
    sideNode.className = `turn-side ${slot.side}`;
    actionNode.textContent = `${slot.kind} ${index} of ${sameKind.length} · ${slotLabel(slot.slot)}`;
  }
  progress.textContent = `${game.actionCount} / ${DRAFT_SEQUENCE.length} actions`;
  updateClock();
}

function updateClock() {
  const node = $('#clock');
  const minutes = Math.floor(Math.max(app.timer, 0) / 60);
  const seconds = Math.max(app.timer, 0) % 60;
  node.textContent = `${minutes}:${String(seconds).padStart(2, '0')}`;
  node.classList.toggle('low', app.timer <= 5);
}

function renderWinrate() {
  const picks = viewedPicks();
  const result = draftWinrate(picks, { registry, prior, model: MODEL });
  const blue = result.blue * 100;
  $('#wr-blue-fill').style.width = `${blue.toFixed(1)}%`;
  $('#wr-blue').textContent = `${blue.toFixed(1)}% blue`;
  $('#wr-red').textContent = `${(100 - blue).toFixed(1)}% red`;
  $('#winrate-confidence').textContent = `${confidenceLabel(result.coverage)} confidence`;
  const holdout = MODEL.metrics?.holdout;
  $('#model-note').textContent = holdout
    ? `model: ${MODEL.metrics.split.testSeason} hold-out AUC ${holdout.auc.toFixed(2)}`
    : 'baseline model';

  const reasons = $('#winrate-reasons');
  reasons.replaceChildren();
  explainText(result.features, MODEL, 'blue', 3).forEach((row) => {
    const item = document.createElement('li');
    item.className = row.helps ? 'good' : 'bad';
    item.textContent = `${row.helps ? '▲' : '▼'} Blue ${row.helps ? 'edge' : 'deficit'} in ${row.label} (≈${row.points} pts)`;
    reasons.appendChild(item);
  });
  if (!picks.blue.length && !picks.red.length) {
    const item = document.createElement('li');
    item.textContent = 'No picks yet — the bar starts at 50% and sharpens with every pick.';
    reasons.appendChild(item);
  }
}

function renderPool() {
  const game = viewedGame();
  const used = game.used();
  const locked = game.locked;
  const list = registry.search(app.search, { role: app.role || null });
  const holder = $('#champ-grid');
  holder.replaceChildren();
  const priority = new Set((scouting.report(app.scoutTeam)?.signaturePicks || []).map((row) => row.championId));

  for (const champ of list) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'champ';
    button.setAttribute('role', 'option');
    if (priority.has(champ.id)) button.classList.add('priority');
    if (locked.has(champ.id)) {
      button.classList.add('unavailable', 'fearless');
      button.title = `${champ.name} — played earlier in this series (Fearless)`;
    } else if (used.has(champ.id)) {
      button.classList.add('unavailable');
      button.title = `${champ.name} — already banned or picked in this game`;
    } else {
      button.title = `${champ.name} — ${champ.roles.join(' / ')} · ${champ.dmg}`;
      button.addEventListener('click', () => applyChampion(champ.id));
    }
    button.append(iconEl(champ));
    button.append(div('name', champ.name));
    holder.appendChild(button);
  }
  const availableCount = list.filter((champ) => !used.has(champ.id) && !locked.has(champ.id)).length;
  $('#pool-count').textContent = `${availableCount} available of ${list.length} shown`;
}

function barRow(label, blueValue, redValue, max, format = (v) => v.toFixed(2)) {
  const row = div('bar-row');
  row.append(div('', label));
  const track = div('bar-track');
  const fill = div('bar-fill ' + (blueValue >= redValue ? 'bar-blue' : 'bar-red'));
  const width = Math.max(2, Math.min(100, (Math.max(blueValue, redValue) / max) * 100));
  fill.style.width = `${width}%`;
  track.appendChild(fill);
  row.append(track, div('bar-value', `${format(blueValue)} / ${format(redValue)}`));
  return row;
}

function renderCoach() {
  const game = viewedGame();
  const picks = viewedPicks();
  const { blue, red } = matchupFeatures(picks.blue, picks.red, { registry, prior });
  const holder = $('#coach-analysis');
  holder.replaceChildren();

  const compCard = div('card');
  compCard.append(div('h3', 'Composition: blue / red'));
  compCard.append(div('muted', 'The bar shows whichever side leads; the numbers are blue / red.'));
  compCard.append(barRow('Damage AD', blue.ad + blue.hybrid * 0.5, red.ad + red.hybrid * 0.5, 5, (v) => v.toFixed(1)));
  compCard.append(barRow('Damage AP', blue.ap + blue.hybrid * 0.5, red.ap + red.hybrid * 0.5, 5, (v) => v.toFixed(1)));
  compCard.append(barRow('CC', blue.cc, red.cc, 3));
  compCard.append(barRow('Frontline', blue.frontline, red.frontline, 3));
  compCard.append(barRow('Engage', blue.engage, red.engage, 3));
  compCard.append(barRow('Peel', blue.peel, red.peel, 3));
  compCard.append(barRow('Mobility', blue.mobility, red.mobility, 3));
  compCard.append(barRow('Early power', blue.early, red.early, 3));
  compCard.append(barRow('Late scaling', blue.late, red.late, 3));
  holder.appendChild(compCard);

  const notesCard = div('card');
  notesCard.append(div('h3', 'What this comp wants to do'));
  const list = document.createElement('ul');
  list.className = 'notes-list';
  const notes = compositionNotes(blue, red).slice(0, 5);
  if (!notes.length) {
    const item = document.createElement('li');
    item.textContent = 'Pick a few champions to see how the comp wants to fight.';
    list.appendChild(item);
  }
  for (const note of notes) {
    const item = document.createElement('li');
    item.className = note.tone;
    item.textContent = note.text;
    list.appendChild(item);
  }
  const redNotes = compositionNotes(red, blue).slice(0, 2);
  for (const note of redNotes) {
    const item = document.createElement('li');
    item.className = note.tone;
    item.textContent = `${app.series.redName}: ${note.text}`;
    list.appendChild(item);
  }
  notesCard.appendChild(list);
  holder.appendChild(notesCard);

  // Recommendations
  const slot = game.currentSlot;
  const recs = $('#coach-recs');
  recs.replaceChildren();
  const kind = slot?.kind || 'pick';
  $('#coach-slot-kind').textContent = kind;
  const side = slot?.side || 'blue';
  const available = game.available(registry.ids());
  $('#coach-rec-hint').textContent = slot
    ? `For ${sideLabel(side)}'s ${slotLabel(slot.slot)} · ${available.length} champions still available`
    : 'Draft complete — switch games or clear a slot to keep planning.';

  const rows = kind === 'ban'
    ? recommendBans({ picks, side, registry, scouting, opponentTeam: app.scoutTeam, available, limit: 6 })
    : recommendPicks({
        picks, side, registry, prior, model: MODEL, scouting, opponentTeam: app.scoutTeam, available, limit: 6,
      });

  if (!slot) {
    const item = document.createElement('li');
    item.className = 'muted';
    item.textContent = 'Draft complete — start the next game or clear a slot to get recommendations again.';
    recs.appendChild(item);
    return;
  }
  if (!rows.length) {
    const item = document.createElement('li');
    item.className = 'muted';
    item.textContent = 'No recommendation available (scouting data missing for this opponent).';
    recs.appendChild(item);
    return;
  }

  rows.forEach((row, index) => {
    const item = document.createElement('li');
    const rank = div('rank', String(index + 1));
    const champ = registry.get(row.championId);
    const main = div('rec-main');
    main.append(div('rec-name', champ.name));
    const why = (row.reasons || []).slice(0, 2).join(' · ');
    main.append(div('rec-why', why));
    const score = div('rec-score', kind === 'ban' ? row.score.toFixed(2) : `${row.delta >= 0 ? '+' : ''}${(row.delta * 100).toFixed(1)}`);
    if (kind !== 'ban' && row.delta < 0) score.classList.add('neg');
    const take = document.createElement('button');
    take.className = 'btn small take';
    take.textContent = kind === 'ban' ? 'Ban' : 'Pick';
    take.addEventListener('click', () => applyChampion(row.championId));
    item.append(rank, iconEl(champ), main, score, take);
    recs.appendChild(item);
  });
}

function scoutRow(championId, numbers, actionLabel = null, onAction = null) {
  const row = div('scout-row');
  const champ = registry.get(championId);
  row.append(iconEl(champ));
  const main = div('rec-main');
  main.append(div('rec-name', champ ? champ.name : championId));
  row.append(main);
  const num = div('num', numbers);
  row.append(num);
  if (actionLabel && onAction) {
    const button = document.createElement('button');
    button.textContent = actionLabel;
    button.addEventListener('click', onAction);
    row.appendChild(button);
  }
  return row;
}

function confidenceTag(level) {
  const tag = document.createElement('span');
  tag.className = `tag ${level}`;
  tag.textContent = level;
  return tag;
}

function renderScout() {
  const select = $('#scout-team');
  const names = scouting.teamNames();
  if (!names.length) return;
  if (!app.scoutTeam || !scouting.has(app.scoutTeam)) {
    app.scoutTeam = scouting.has(app.series.redName) ? app.series.redName : names[0];
  }
  select.replaceChildren();
  for (const name of names) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = `${name} (${scouting.get(name).games} games)`;
    option.selected = name === app.scoutTeam;
    select.appendChild(option);
  }

  const report = scouting.report(app.scoutTeam);
  const holder = $('#scout-body');
  holder.replaceChildren();
  if (!report) {
    holder.textContent = 'No scouting data for this team.';
    return;
  }
  $('#scout-meta').replaceChildren(
    document.createTextNode(`${report.series} series · ${report.games} games · ${(report.winRate * 100).toFixed(0)}% win rate · `),
    confidenceTag(report.confidence),
  );

  const section = (title, hint) => {
    const node = div('scout-section');
    node.append(div('h4', title));
    if (hint) node.append(div('muted', hint));
    return node;
  };

  const signature = section('Signature picks', `Picked far more often than the league average (${report.games} games).`);
  const currentKind = app.series.currentGame.currentSlot?.kind === 'ban' ? 'Ban' : 'Pick';
  for (const row of report.signaturePicks) {
    const numbers = `${row.picks}/${row.games} · ${row.lift.toFixed(1)}×`;
    signature.append(scoutRow(row.championId, numbers, currentKind, () => applyChampion(row.championId)));
  }
  holder.appendChild(signature);

  const bans = section('Ban priorities', 'What they remove first — a read on how they want the game to look.');
  for (const row of report.banTargets) {
    bans.append(scoutRow(row.championId, `${row.bans} bans`));
  }
  holder.appendChild(bans);

  const open = section('What they leave open', 'Champions they play but rarely ban against — available more often than you would expect.');
  for (const row of report.leftOpen) {
    open.append(scoutRow(row.championId, `${row.picks}/${row.games} · ${(row.bansAgainstRate * 100).toFixed(0)}% banned`));
  }
  holder.appendChild(open);

  const fearless = section('Fearless shift: Game 1 → Game 3+', 'Which comfort picks survive the shrinking pool.');
  if (report.fearless) {
    fearless.append(div('muted', report.fearless.summary));
    for (const row of report.fearless.drops) {
      const shift = div('shift');
      shift.append(iconEl(registry.get(row.championId)));
      shift.append(div('', `${champName(row.championId)} — Game 1 favourite`));
      shift.append(div('arrow', `${row.g1} → ${row.g3}`));
      fearless.append(shift);
    }
    for (const row of report.fearless.rises) {
      const shift = div('shift');
      shift.append(iconEl(registry.get(row.championId)));
      shift.append(div('', `${champName(row.championId)} — deeper pool`));
      shift.append(div('arrow', `${row.g1} → ${row.g3}`));
      fearless.append(shift);
    }
  }
  holder.appendChild(fearless);

  const side = section('Side preference', 'Blue-side first pick habits and record.');
  if (report.side) {
    side.append(div('muted', `Blue ${report.side.blue} games (${(report.side.blueWinRate * 100).toFixed(0)}% won) · Red ${report.side.red} games (${(report.side.redWinRate * 100).toFixed(0)}% won)`));
    for (const row of report.side.firstPicks) {
      side.append(scoutRow(row.championId, `${row.count}× first pick`));
    }
  }
  holder.appendChild(side);
}

function renderModel() {
  const metrics = MODEL.metrics;
  const holder = $('#model-metrics');
  holder.replaceChildren();
  if (!metrics) {
    holder.textContent = 'No trained model loaded.';
    return;
  }
  const cards = [
    ['Hold-out AUC', metrics.holdout.auc.toFixed(3), `${metrics.holdout.games} games from ${MODEL.metrics.split.testSeason}`],
    ['Hold-out accuracy', pct(metrics.holdout.accuracy, 1), 'vs 50% coin flip'],
    ['Hold-out log loss', metrics.holdout.logLoss.toFixed(4), `baseline ${metrics.holdout.baseLogLoss.toFixed(4)}`],
    ['5-fold CV AUC', metrics.crossValidation.auc.toFixed(3), `${metrics.crossValidation.folds} folds, all games`],
    ['Training games', String(metrics.train.games), MODEL.metrics.split.trainSeason],
    ['Blue-side base rate', pct(metrics.holdout.blueWinRate, 1), 'what a coin flip would say'],
  ];
  for (const [label, value, sub] of cards) {
    const node = div('metric');
    node.append(div('k', label), div('v', value), div('s', sub));
    holder.appendChild(node);
  }

  const weights = $('#model-weights');
  weights.replaceChildren();
  const head = document.createElement('tr');
  for (const label of ['Feature', 'Weight', 'Direction']) {
    const th = document.createElement('th');
    th.textContent = label;
    head.appendChild(th);
  }
  weights.appendChild(head);
  const sorted = Object.entries(MODEL.weights).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  for (const [name, value] of sorted) {
    const row = document.createElement('tr');
    const td1 = document.createElement('td');
    td1.textContent = name;
    const td2 = document.createElement('td');
    td2.className = 'num';
    td2.textContent = value.toFixed(3);
    const td3 = document.createElement('td');
    td3.textContent = Math.abs(value) < 1e-6 ? 'no effect in this sample' : value > 0 ? 'favours the side with more' : 'shape effect';
    row.append(td1, td2, td3);
    weights.appendChild(row);
  }

  const calibration = $('#model-calibration');
  calibration.replaceChildren();
  const headRow = document.createElement('tr');
  for (const label of ['Predicted range', 'Predicted', 'Actual', 'Games']) {
    const th = document.createElement('th');
    th.textContent = label;
    headRow.appendChild(th);
  }
  calibration.appendChild(headRow);
  for (const row of metrics.calibration || []) {
    const tr = document.createElement('tr');
    const cells = [row.range, pct(row.predicted, 1), pct(row.actual, 1), String(row.games)];
    cells.forEach((cell, index) => {
      const td = document.createElement('td');
      td.textContent = cell;
      if (index > 0) td.className = 'num';
      tr.appendChild(td);
    });
    calibration.appendChild(tr);
  }
}

function renderFearless() {
  const game = viewedGame();
  const holder = $('#fearless-pool');
  holder.replaceChildren();
  const strip = $('#fearless-strip');
  strip.replaceChildren();
  const history = app.series.championHistory();
  const lockedHere = Array.from(game.locked);
  $('#fearless-count').textContent = app.series.fearless
    ? `${lockedHere.length} locked before Game ${app.viewIndex + 1}`
    : 'off for this series';
  $('#fearless-strip-label').textContent = app.series.fearless
    ? `Fearless pool · ${lockedHere.length} locked`
    : 'Fearless off';
  if (!app.series.fearless) {
    holder.append(div('muted', 'Fearless Draft is off: every champion is available in every game.'));
    strip.append(div('fs-empty', 'Fearless Draft is off — every champion is available in every game.'));
    return;
  }
  if (!lockedHere.length) {
    holder.append(div('muted', 'Nothing locked yet — Game 1 uses the full pool.'));
    strip.append(div('fs-empty', 'Nothing locked yet — Game 1 uses the full pool.'));
    return;
  }
  for (const championId of lockedHere) {
    const champ = registry.get(championId);
    if (!champ) continue;
    const node = div('fp-item');
    node.append(iconEl(champ));
    const games = history.get(championId) || [];
    node.append(div('', `G${games.join(',')}`));
    node.title = `${champ.name} — played in game ${games.join(', ')}`;
    node.style.position = 'relative';
    holder.appendChild(node);
    const stripNode = node.cloneNode(true);
    strip.appendChild(stripNode);
  }
}

function renderNotes() {
  const notes = $('#notes');
  if (notes.value !== app.series.notes) notes.value = app.series.notes || '';
}

/* ------------------------------------------------------------------ dialogs */

function openShare() {
  const code = encodeSeries(app.series);
  $('#share-code').value = code;
  $('#share-dialog').showModal();
}

function openLoad() {
  $('#load-code').value = '';
  $('#load-file').value = '';
  $('#load-error').hidden = true;
  $('#load-dialog').showModal();
}

function loadFromCode(code) {
  try {
    const series = decodeSeries(code, Series, { registry });
    app.series = series;
    app.viewIndex = series.currentGameIndex;
    saveState();
    renderAll();
    $('#load-dialog').close();
    toast(`Loaded ${series.blueName} vs ${series.redName} (${series.format}).`);
  } catch (error) {
    const node = $('#load-error');
    node.hidden = false;
    node.textContent = error instanceof ShareError ? error.message : `Could not load: ${error.message}`;
  }
}

function exportSeries() {
  const blob = new Blob([JSON.stringify(app.series.toJSON(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  link.href = url;
  link.download = `draftcoach-${app.series.blueName.replace(/\s+/g, '')}-vs-${app.series.redName.replace(/\s+/g, '')}-${stamp}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/* --------------------------------------------------------------------- demo */

function resolveChampion(name) {
  const normalized = normalizeName(name);
  const byName = registry.byName.get(normalized);
  if (byName) return byName.id;
  const byId = registry.byId.get(name.replace(/[’']/g, "'"));
  return byId ? byId.id : null;
}

function buildDemoQueue() {
  const queue = [];
  DEMO.games.forEach((game, index) => {
    game.steps.forEach(([kind, name, caption]) => {
      queue.push({ kind, name, caption, game: index });
    });
    queue.push({ endGame: index, winner: game.winner, caption: game.caption });
  });
  return queue;
}

function stopDemo() {
  clearInterval(app.demoTimer);
  app.demoTimer = null;
  app.demoQueue = null;
  $('#demo-caption').hidden = true;
  $('#demo-btn').textContent = '▶ Demo';
}

function startDemo() {
  stopDemo();
  app.series = newSeries({ blueName: DEMO.blueName, redName: DEMO.redName, format: DEMO.format, fearless: DEMO.fearless });
  app.viewIndex = 0;
  app.scoutTeam = scouting.has(DEMO.redName) ? DEMO.redName : app.scoutTeam;
  app.timer = ACTION_SECONDS;
  app.demoQueue = buildDemoQueue();
  app.demoIndex = 0;
  $('#demo-caption').hidden = false;
  $('#demo-btn').textContent = '■ Stop';
  saveState();
  renderAll();

  const tick = () => {
    const item = app.demoQueue[app.demoIndex];
    if (!item) {
      stopDemo();
      toast('Demo complete — Cloud9 Kia take the series 2-1.');
      return;
    }
    app.demoIndex += 1;
    if (item.endGame !== undefined) {
      const game = app.series.games[item.endGame];
      if (game && game.isComplete) {
        try { app.series.setGameWinner(item.winner, item.endGame); } catch { /* already set */ }
      }
      if (app.series.canStartNextGame()) {
        app.series.startNextGame();
        app.viewIndex = app.series.currentGameIndex;
      } else {
        app.viewIndex = item.endGame;
      }
      if (item.caption) $('#demo-caption').textContent = item.caption;
    } else {
      const championId = resolveChampion(item.name);
      const game = app.series.currentGame;
      if (championId && game.currentSlot) {
        try { game.pick(championId); } catch (error) { console.warn('demo step skipped', item.name, error.message); }
      }
      if (item.caption) $('#demo-caption').textContent = item.caption;
    }
    app.timer = ACTION_SECONDS;
    saveState();
    renderAll();
  };

  app.demoTimer = setInterval(tick, 520);
}

/* ------------------------------------------------------------------- wiring */

function wire() {
  $('#series-form').addEventListener('submit', (event) => {
    event.preventDefault();
    stopDemo();
    app.series = newSeries({
      blueName: $('#blue-name').value.trim() || 'Blue',
      redName: $('#red-name').value.trim() || 'Red',
      format: $('#format').value,
      fearless: $('#fearless').checked,
    });
    app.viewIndex = 0;
    app.scoutTeam = scouting.has(app.series.redName) ? app.series.redName : app.scoutTeam;
    saveState();
    renderAll();
  });

  $('#champ-search').addEventListener('input', (event) => {
    app.search = event.target.value;
    renderPool();
  });

  $('#role-chips').addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    app.role = chip.dataset.role;
    $$('#role-chips .chip').forEach((node) => node.classList.toggle('active', node === chip));
    renderPool();
  });

  $$('.tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      app.tab = button.dataset.tab;
      $$('.tabs button').forEach((node) => node.setAttribute('aria-selected', String(node === button)));
      ['pool', 'coach', 'scout', 'model'].forEach((tab) => {
        $(`#tab-${tab}`).hidden = tab !== app.tab;
      });
    });
  });

  $('#scout-team').addEventListener('change', (event) => {
    app.scoutTeam = event.target.value;
    renderScout();
    renderPool();
    renderCoach();
  });

  $('#undo-btn').addEventListener('click', undo);
  $('#redo-btn').addEventListener('click', redo);
  $('#reset-btn').addEventListener('click', () => {
    if (!isViewingLatest()) return;
    app.series.currentGame.reset();
    saveState();
    renderAll();
    toast('Game cleared.');
  });
  $('#next-game').addEventListener('click', startNextGame);
  $('#demo-btn').addEventListener('click', () => (app.demoTimer ? stopDemo() : startDemo()));
  $('#share-btn').addEventListener('click', openShare);
  $('#load-btn').addEventListener('click', openLoad);
  $('#export-btn').addEventListener('click', exportSeries);

  $('#copy-share').addEventListener('click', async (event) => {
    event.preventDefault();
    const code = $('#share-code').value;
    try {
      await navigator.clipboard.writeText(code);
      toast('Share code copied.');
    } catch {
      $('#share-code').select();
      toast('Press Ctrl+C to copy the selected code.');
    }
  });

  $('#do-load').addEventListener('click', (event) => {
    event.preventDefault();
    const code = $('#load-code').value.trim();
    if (code) loadFromCode(code);
    else $('#load-error').hidden = false;
    if (!code) $('#load-error').textContent = 'Paste a share code or choose a JSON file.';
  });

  $('#load-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const series = Series.fromJSON(json, { registry });
      app.series = series;
      app.viewIndex = series.currentGameIndex;
      saveState();
      renderAll();
      $('#load-dialog').close();
      toast('Series file loaded.');
    } catch (error) {
      const node = $('#load-error');
      node.hidden = false;
      node.textContent = `Could not read that file: ${error.message}`;
    }
  });

  $('#notes').addEventListener('input', (event) => {
    app.series.notes = event.target.value;
    saveState();
  });

  document.addEventListener('keydown', (event) => {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    }
    if (!typing && event.key === '/') {
      event.preventDefault();
      $('#champ-search').focus();
    }
    if (!typing && event.key === 'Escape') {
      $$('dialog[open]').forEach((dialog) => dialog.close());
    }
  });

  app.timerHandle = setInterval(() => {
    if (!app.demoTimer && isViewingLatest() && app.series.currentGame.currentSlot) {
      app.timer = Math.max(0, app.timer - 1);
      updateClock();
    }
  }, 1000);
}

/* --------------------------------------------------------------------- boot */

function boot() {
  const restored = restoreState();
  app.series = restored || newSeries({ blueName: 'Cloud9 Kia', redName: 'Team Liquid Alienware', format: 'Bo3', fearless: true });
  app.viewIndex = app.series.currentGameIndex;
  app.scoutTeam = scouting.has(app.series.redName) ? app.series.redName : scouting.teamNames()[0];
  wire();
  renderAll();
  if (!restored) saveState();
  else toast('Restored your last series — press “New series” to start over.');
  console.info(`DraftCoach ready · ${registry.size} champions · ${CHAMPION_STATS_META.games} scouted games · model ${MODEL.metrics ? 'hold-out AUC ' + MODEL.metrics.holdout.auc : 'baseline'}`);
}

boot();

// Expose a tiny debug surface for the demo video and for tests in the browser.
window.DraftCoach = { app, registry, scouting, MODEL, predict };
