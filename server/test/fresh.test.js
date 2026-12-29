import test from 'node:test';
import assert from 'node:assert/strict';
import { historyStore } from '../src/history/history.js';
import { MimesGame, cardsPerRound } from '../src/games/mimes/MimesGame.js';
import { FrontGame } from '../src/games/front/FrontGame.js';
import { DessinGame } from '../src/games/dessin/DessinGame.js';
import { QuiSuisJeGame } from '../src/games/quisuisje/QuiSuisJeGame.js';
import { VeriteGame } from '../src/games/verite/VeriteGame.js';
import { freshOrder, markSeen } from '../src/games/kit/fresh.js';
import { makeRoom } from './helpers.js';

historyStore.add = () => {};

/** Joue une partie de Mimes et rend les mots trouvés, manche par manche. */
function playMimes(g, host) {
  const rounds = g.options.modes.map(() => []);
  if (g.phase === 'TEAMS') g.handleAction(host, 'begin');
  let guard = 0;
  while (g.phase !== 'GAME_OVER') {
    assert.ok(guard++ < 2000);
    if (g.phase === 'ROUND_END') g.handleAction(host, 'next');
    else if (g.phase === 'READY') g.handleAction(g.actorId, 'go');
    else if (guard % 7 === 0) g.handleAction(g.actorId, 'pass', { no: g.cardNo });
    else { rounds[g.roundIdx].push(g.card.w); g.handleAction(g.actorId, 'found', { no: g.cardNo }); }
  }
  return rounds;
}
const distinct = (list) => assert.equal(new Set(list).size, list.length);

test('Mimes : aucun mot de la manche 1 ne revient aux manches 2 et 3, ni quand on rejoue', () => {
  const { room, ids } = makeRoom(4);
  room.startGame(MimesGame, { cards: 30 }); const g = room.gameInstance;
  const first = playMimes(g, ids[0]);
  assert.deepEqual(first.map((r) => r.length), [30, 30, 30]); distinct(first.flat());
  g.handleAction(ids[0], 'restart');
  const second = playMimes(g, ids[0]); distinct([...first.flat(), ...second.flat()]);
  g.cleanup(); room.gameInstance = null;
  // retour au salon, puis un autre jeu avec les mêmes mots
  room.startGame(FrontGame, { laps: 1 }); const f = room.gameInstance; const words = [];
  for (let k = 0; k < 40; k++) { f._draw(); words.push(f.card.w); }
  distinct([...first.flat(), ...second.flat(), ...words]); f.cleanup();
});

test('Mimes : les mêmes cartes si l\'hôte le choisit, et moins de cartes plutôt que des répétitions', () => {
  const { room, ids } = makeRoom(4);
  room.startGame(MimesGame, { cards: 20, same: true }); let g = room.gameInstance;
  const [a, b, c] = playMimes(g, ids[0]).map((r) => [...r].sort()); assert.deepEqual(a, b); assert.deepEqual(b, c); assert.equal(a.length, 20); distinct(a);
  g.cleanup(); room.gameInstance = null;
  const own = Array.from({ length: 48 }, (_, i) => `Carte ${i}`).join('\n');
  room.startGame(MimesGame, { cards: 50, custom: own, customOnly: true }); g = room.gameInstance;
  const r = playMimes(g, ids[0]); assert.deepEqual(r.map((x) => x.length), [16, 16, 16]); distinct(r.flat()); g.cleanup();
  assert.deepEqual([cardsPerRound(30, 443, 3, false), cardsPerRound(30, 45, 3, false), cardsPerRound(30, 45, 3, true), cardsPerRound(30, 12, 3, false), cardsPerRound(20, 200, 1, false)], [30, 15, 30, 10, 20]);
});

test('Dessin, Qui suis-je et Action ou vérité : pas de répétition d\'une partie à l\'autre', () => {
  const { room, ids } = makeRoom(4); const seen = [];
  for (let k = 0; k < 3; k++) {
    room.startGame(DessinGame, { laps: 2 }); const d = room.gameInstance;
    while (d.phase !== 'GAME_OVER') { if (d.phase === 'CHOOSE') seen.push(...d.choices.map((c) => c.w)); d.handleAction(ids[0], 'skip'); if (seen.length > 900) break; }
    d.cleanup(); room.gameInstance = null;
    room.startGame(QuiSuisJeGame, {}); const q = room.gameInstance; q.handleAction(ids[0], 'begin');
    while (q.phase !== 'GAME_OVER') { if (q.phase === 'PLAY') { seen.push(...q.teams.map((t) => t.card.w)); q.handleAction(ids[0], 'stop'); } else q.handleAction(ids[0], 'next'); }
    q.cleanup(); room.gameInstance = null;
  }
  assert.ok(seen.length > 60); distinct(seen.map((w) => w.toLowerCase()));
  const asked = [];
  for (let k = 0; k < 2; k++) { room.startGame(VeriteGame, {}); const v = room.gameInstance; for (let i = 0; i < 12; i++) { v.playerId = ids[0]; const before = v.piles.verite.length || v._pile('verite').length; assert.ok(before > 0); v._draw('verite'); asked.push(room._seenCards.verite[0]); } v.cleanup(); room.gameInstance = null; }
  distinct(asked);
});

test('mémoire des cartes : jamais vues, puis les plus anciennes', () => {
  const room = {}; const cards = Array.from({ length: 10 }, (_, i) => ({ w: `m${i}` }));
  for (let i = 0; i < 8; i++) markSeen(room, `M${i}`);
  const o = freshOrder(room, cards).map((c) => c.w);
  assert.deepEqual(o.slice(0, 2).sort(), ['m8', 'm9']); assert.deepEqual(o.slice(2, 6).sort(), ['m0', 'm1', 'm2', 'm3']); distinct(o); assert.equal(o.length, 10);
  assert.deepEqual(freshOrder({}, cards, [{ w: 'M1', own: 1 }, { w: 'x' }]).slice(0, 2).map((c) => c.w).sort(), ['M1', 'x']);
  assert.equal(freshOrder({}, cards, [{ w: 'M1' }]).length, 10);
});

test('Mimes : une carte passée, ratée ou restée en main ne va jamais à l\'autre équipe', () => {
  const { room, ids } = makeRoom(4);
  room.startGame(MimesGame, { cards: 30 }); const g = room.gameInstance; g.handleAction(ids[0], 'begin');
  const shown = []; let turns = 0;
  while (turns < 24) {
    if (g.phase === 'ROUND_END') { g.handleAction(ids[0], 'next'); continue; }
    if (g.phase === 'GAME_OVER') break;
    g.handleAction(g.actorId, 'go'); const left = g.pile.length + 1; shown.push(g.card.w);
    g.handleAction(g.actorId, 'pass', { no: g.cardNo }); shown.push(g.card.w); assert.equal(g.pile.length + 1, left, 'le paquet garde sa taille');
    g.handleAction(ids.find((x) => g.team.get(x) !== g.turnTeam), 'fault', { no: g.cardNo }); shown.push(g.card.w);
    g.handleAction(g.actorId, 'found', { no: g.cardNo }); if (g.card) shown.push(g.card.w);
    if (g.phase === 'TURN') g._endTurn();
    turns += 1;
  }
  assert.ok(shown.length > 80); distinct(shown); g.cleanup();
});

test('plus de 1400 cartes à mimer', async () => {
  const { CATEGORIES } = await import('../src/games/mimes/words.js');
  assert.ok(CATEGORIES.reduce((n, c) => n + c.words.length, 0) >= 1443);
  assert.ok(CATEGORIES.every((c) => c.words.every((w) => w.length <= 45)));
});
