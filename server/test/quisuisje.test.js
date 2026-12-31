import test from 'node:test';
import assert from 'node:assert/strict';
import { historyStore } from '../src/history/history.js';
import { QuiSuisJeGame, formatFor, pairsFor, roundsFor } from '../src/games/quisuisje/QuiSuisJeGame.js';
import { cardsOf, listDecks } from '../src/games/quisuisje/cards.js';
import * as client from '../../client/src/games/quisuisje/plan.js';
import { makeRoom } from './helpers.js';

const saved = [];
historyStore.add = (r) => saved.push(r);
const setup = (n, opts = {}, together = false) => { const r = makeRoom(n); r.room.together = together; r.room.startGame(QuiSuisJeGame, opts); return { ...r, g: r.room.gameInstance }; };
const mate = (team) => team.ids.find((id) => id !== team.guesserId);
const say = (g, i, v) => g.handleAction(mate(g.teams[i]), 'answer', { t: i, n: g.teams[i].q, v });
const leave = (room, g, id) => { room.players.delete(id); g.onPlayerLeft(id); };

test('Qui suis-je : cartes et calculs identiques côté téléphone', () => {
  for (const d of listDecks()) assert.ok(d.count >= 15, `${d.id} ${d.count}`);
  assert.ok(!listDecks().some((d) => d.id === 'actions'));
  const all = cardsOf([]); assert.equal(new Set(all.map((c) => c.w.toLowerCase())).size, all.length); assert.ok(all.length > 300);
  for (const f of ['auto', 'fixe', 'tournant']) for (let n = 4; n <= 14; n++) for (const l of [1, 2, 3]) {
    assert.equal(client.formatFor(f, n), formatFor(f, n)); assert.equal(client.roundsFor(f, n, l), roundsFor(f, n, l));
  }
});

test('Qui suis-je à 5 : chacun est maître une fois, joue une fois avec chacun, devine et répond deux fois', () => {
  for (const n of [5, 7, 9]) {
    const order = Array.from({ length: n }, (_, i) => `j${i}`);
    const masters = new Map(); const pairs = new Set(); const guess = new Map();
    for (let r = 0; r < n; r++) {
      const x = pairsFor(order, r);
      masters.set(x.masterId, (masters.get(x.masterId) || 0) + 1);
      assert.equal(new Set([x.masterId, ...x.pairs.flat()]).size, n);
      for (const [a, b] of x.pairs) { pairs.add([a, b].sort().join()); guess.set(a, (guess.get(a) || 0) + 1); }
    }
    assert.deepEqual([...masters.values()], Array(n).fill(1));
    assert.equal(pairs.size, (n * (n - 1)) / 2);
    assert.deepEqual([...guess.values()], Array(n).fill((n - 1) / 2));
  }
  for (const n of [4, 6, 8]) {
    const order = Array.from({ length: n }, (_, i) => `j${i}`); const pairs = new Set();
    for (let r = 0; r < n - 1; r++) { const x = pairsFor(order, r); assert.equal(new Set(x.pairs.flat()).size, n); x.pairs.forEach((p) => pairs.add([...p].sort().join())); }
    assert.equal(pairs.size, (n * (n - 1)) / 2);
  }
});

test('Qui suis-je à 4 : 2 contre 2, oui rejoue, non passe la main, rôles échangés', () => {
  const { g, ids, room } = setup(4, { turnSec: 0 });
  assert.deepEqual([g.phase, g.format, g.fixed.map((m) => m.length)], ['TEAMS', 'fixe', [2, 2]]);
  const [a, b] = [g.fixed[0][0], g.fixed[1][0]];
  g.handleAction(a, 'swapWith', { id: b });
  assert.ok(g.fixed[1].includes(a) && g.fixed[0].includes(b));
  g.handleAction(ids[1], 'begin'); assert.equal(g.phase, 'TEAMS');
  g.handleAction(room.hostId, 'begin'); assert.equal(g.phase, 'PLAY');
  assert.equal(g.turn, 0);
  const first = g.teams.map((t) => t.guesserId);
  g.handleAction(first[0], 'answer', { t: 0, n: 0, v: 'found' }); assert.equal(g.phase, 'PLAY', 'le devineur ne valide pas lui-même');
  g.handleAction(mate(g.teams[1]), 'answer', { t: 0, n: 0, v: 'yes' }); assert.equal(g.teams[0].q, 0, "l'adversaire ne répond pas");
  say(g, 1, 'found'); assert.equal(g.phase, 'PLAY', 'pas son tour');
  say(g, 0, 'yes'); assert.equal(g.turn, 0);
  g.handleAction(mate(g.teams[0]), 'answer', { t: 0, n: 0, v: 'no' }); assert.equal(g.teams[0].q, 1, 'double appui ignoré');
  g.handleAction(mate(g.teams[0]), 'answer', { t: 0, n: 1, v: 'peut-être' }); assert.equal(g.teams[0].q, 1);
  say(g, 0, 'no'); assert.equal(g.turn, 1);
  say(g, 1, 'found'); assert.equal(g.phase, 'RESULT');
  assert.deepEqual(g.points, [0, 1]);
  g.handleAction(room.hostId, 'next');
  assert.ok(g.teams.every((t, i) => t.guesserId !== first[i]), 'les rôles tournent');
  assert.equal(g.turn, 1, "l'autre équipe commence");
  // 1-1, puis 2-2 après 4 manches : manche décisive
  say(g, 1, 'no'); say(g, 0, 'found'); g.handleAction(room.hostId, 'next');
  say(g, 0, 'found'); g.handleAction(room.hostId, 'next'); say(g, 1, 'found');
  assert.deepEqual([g.round, g.points], [4, [2, 2]]);
  g.handleAction(room.hostId, 'next'); assert.equal(g.getPublicState().decisive, true);
  say(g, g.turn, 'found'); g.handleAction(room.hostId, 'next');
  assert.equal(g.phase, 'GAME_OVER'); assert.equal(g.winners().length, 1);
  const rec = saved.at(-1);
  assert.equal(rec.game, 'quisuisje'); assert.equal(JSON.stringify(rec).includes('Manche 5'), true);
  g.cleanup();
});

test("Qui suis-je : la carte reste secrète pour celui qui devine et pour l'écran", () => {
  for (const oral of [false, true]) {
    const { g, room } = setup(5, { format: 'tournant', turnSec: 0 }, oral);
    assert.equal(g.phase, 'PREP');
    g.handleAction(g.masterId, 'setCard', { t: 0, w: 'Zorglub Premier' }); g.handleAction(g.masterId, 'setCard', { t: 1, w: 'Zorglub Second' });
    const other = g.teams[0].guesserId;
    g.handleAction(other, 'setCard', { t: 0, w: 'Triche' }); assert.equal(g.teams[0].card.w, 'Zorglub Premier');
    assert.equal(g.getPrivateStateFor(other).cards, null);
    assert.ok(!JSON.stringify(g.getPublicState()).includes('Zorglub'));
    g.handleAction(g.masterId, 'ready'); assert.equal(g.phase, 'PLAY');
    assert.ok(!JSON.stringify(g.getPublicState()).includes('Zorglub'));
    const p = g.getPrivateStateFor(other);
    assert.deepEqual([p.guess, p.cards[0], p.cards[1].w, p.forehead?.w ?? null], [0, null, 'Zorglub Second', oral ? 'Zorglub Premier' : null]);
    assert.deepEqual(g.getPrivateStateFor(mate(g.teams[0])).answer, [0]);
    assert.deepEqual(g.getPrivateStateFor(g.masterId).answer, []);
    say(g, 0, 'found');
    assert.deepEqual([...g.scores.values()].sort(), [0, 0, 0, 1, 1]);
    assert.equal(room.gameInstance, g); g.cleanup();
  }
});

test('Qui suis-je à 5, équipes fixes : 2 contre 3, on tourne dans le trio', () => {
  const { g, room } = setup(5, { format: 'fixe', turnSec: 0, laps: 2 });
  assert.deepEqual(g.fixed.map((m) => m.length), [2, 3]);
  g.handleAction(room.hostId, 'begin');
  const seen = new Set();
  for (let k = 0; k < 3; k++) {
    seen.add(g.teams[1].guesserId);
    assert.equal(g.teams[1].ids.filter((id) => g.getPrivateStateFor(id).answer.includes(1)).length, 2);
    say(g, g.turn, 'found'); g.handleAction(room.hostId, 'next');
  }
  assert.equal(seen.size, 3);
  // un joueur du duo part : le trio lui prête quelqu'un à la manche suivante
  leave(room, g, g.teams[0].ids[0]);
  assert.deepEqual([g.phase, g.result.winner], ['RESULT', null]);
  g.handleAction(room.hostId, 'next');
  assert.deepEqual([g.phase, g.fixed.map((m) => m.length)], ['PLAY', [2, 2]]);
  leave(room, g, g.teams[0].ids[0]); g.handleAction(room.hostId, 'next');
  assert.equal(g.phase, 'GAME_OVER', 'à trois, on arrête'); g.cleanup();
});

test('Qui suis-je : questions écrites, changement de carte, en même temps, départs', () => {
  const { g, room, ids } = setup(4, { format: 'tournant', turnSec: 0 });
  assert.deepEqual([g.phase, g.masterId, g.total], ['PLAY', null, 3]);
  const [A, B] = g.teams;
  g.handleAction(B.guesserId, 'ask', { text: 'Moi ?' }); assert.equal(B.pending, null);
  g.handleAction(A.guesserId, 'ask', { text: '  Est-ce que <b>je vole ?  ' }); assert.equal(A.pending.text, 'Est-ce que b je vole ?');
  say(g, 0, 'yes'); assert.deepEqual(A.log.at(-1), { v: 'yes', text: 'Est-ce que b je vole ?' }); assert.equal(A.pending, null);
  const before = A.card.w;
  g.handleAction(mate(A), 'swap', { t: 0 }); assert.notEqual(A.card.w, before); assert.equal(g.turn, 1);
  say(g, 1, 'no'); g.handleAction(mate(A), 'swap', { t: 0 }); assert.equal(g.turn, 0, 'une seule fois par manche');
  g.handleAction(room.hostId, 'stop'); assert.equal(g.result.winner, null);
  const late = ids.length; assert.equal(late, 4); g.cleanup();

  const x = setup(4, { pace: 'ensemble' });
  x.g.handleAction(x.room.hostId, 'begin');
  assert.equal(x.g.getPublicState().turn, null); assert.equal(x.g.endsAt, null);
  say(x.g, 1, 'no'); say(x.g, 0, 'no'); say(x.g, 1, 'found'); assert.equal(x.g.result.winner, 1); x.g.cleanup();

  const y = setup(5, { format: 'tournant' });
  leave(y.room, y.g, y.g.masterId); assert.equal(y.g.phase, 'PLAY');
  y.g.cleanup();
  const z = setup(6, {}); z.g.handleAction(z.room.hostId, 'begin'); assert.equal(z.g.teams.length, 3);
  leave(z.room, z.g, z.g.teams[2].ids[0]); z.g.handleAction(z.room.hostId, 'next');
  assert.deepEqual(z.g.fixed.map((m) => m.length).sort(), [0, 2, 3]); assert.equal(z.g.phase, 'PLAY'); z.g.cleanup();
});

test('Qui suis-je : 120 parties au hasard vont au bout', () => {
  for (let k = 0; k < 120; k++) {
    const n = 4 + (k % 8);
    const { g, room } = setup(n, { format: ['auto', 'fixe', 'tournant'][k % 3], pace: k % 5 ? 'tour' : 'ensemble', turnSec: 45, again: k % 2 === 0 });
    let steps = 0;
    while (g.phase !== 'GAME_OVER' && steps++ < 3000) {
      if (g.phase === 'TEAMS') g.handleAction(room.hostId, 'begin');
      else if (g.phase === 'PREP') g.handleAction(g.masterId, 'ready');
      else if (g.phase === 'RESULT') g.handleAction(room.hostId, 'next');
      else {
        if (k % 4 === 3 && steps === 12 && room.players.size > 5) { leave(room, g, [...room.players.keys()].at(-1)); continue; }
        const i = g.options.pace === 'tour' ? g.turn : Math.floor(Math.random() * g.teams.length);
        say(g, i, ['yes', 'no', 'no', 'found'][Math.floor(Math.random() * 4)]);
      }
    }
    assert.equal(g.phase, 'GAME_OVER', `partie ${k}`);
    if (g.format === 'tournant' && k % 4 !== 3) assert.equal(g.round, g.total);
    g.cleanup();
  }
});

test('Qui suis-je : le temps écoulé passe la main', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
  const { g, room, sent } = setup(4, { turnSec: 30 });
  g.handleAction(room.hostId, 'begin');
  t.mock.timers.tick(29_000); assert.equal(g.turn, 0);
  t.mock.timers.tick(1_500); assert.equal(g.turn, 1);
  assert.equal(g.teams[0].log.at(-1).v, 'time'); assert.equal(g.teams[0].q, 0);
  assert.ok(sent.some((m) => m.data?.type === 'answer' && m.data.payload.v === 'time'));
  t.mock.timers.tick(30_000); assert.equal(g.turn, 0);
  g.cleanup();
});

test('Qui suis-je réunis : pas de tour ni de chrono, un seul appui, des indices, et tout le monde joue à 5', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
  const { g, room } = setup(5, {}, true);
  assert.deepEqual([g.format, g.fixed.map((m) => m.length)], ['fixe', [2, 3]]);
  g.handleAction(room.hostId, 'begin');
  g.teams[0].card = { w: 'Tour Eiffel', kind: 'un lieu' }; g.teams[1].card = { w: 'Chat', kind: 'un animal' };
  const pub = () => g.getPublicState();
  assert.equal(pub().turn, null); assert.deepEqual(pub().teams.map((x) => [x.kind, x.mask]), [['un lieu', null], ['un animal', null]]);
  t.mock.timers.tick(60_000); assert.equal(g.phase, 'PLAY'); assert.equal(g.teams[0].log.length, 0, 'personne ne perd la main');
  t.mock.timers.tick(16_000); assert.equal(pub().teams[0].mask, 'T…');
  t.mock.timers.tick(60_000); assert.equal(pub().teams[0].mask, 'T___ E_____');
  t.mock.timers.tick(60_000); assert.equal(pub().teams[0].mask, 'T_u_ E_f_e_');
  assert.ok(!JSON.stringify(pub()).includes('Eiffel'));
  const w = g.teams[1];
  g.handleAction(w.guesserId, 'answer', { t: 1, v: 'found' }); assert.equal(g.phase, 'PLAY', 'le devineur ne valide pas');
  g.handleAction(mate(w), 'answer', { t: 1, v: 'no' }); assert.equal(g.phase, 'PLAY');
  const foe = g.teams[0].ids[0]; g.handleAction(foe, 'swap', { t: 0 }); // le devineur de l'équipe 0 ou son coéquipier
  g.handleAction(foe, 'answer', { t: 1, v: 'found' }); assert.deepEqual([g.phase, g.result.winner], ['RESULT', 1]);
  // personne ne trouve : on montre les cartes et on continue
  g.handleAction(room.hostId, 'next'); t.mock.timers.tick(271_000); assert.deepEqual([g.phase, g.result.reason], ['RESULT', 'time']);
  g.cleanup();
});

test('Qui suis-je réunis : le devineur s\'en va, un coéquipier prend sa place', () => {
  const { g, room } = setup(5, {}, true); g.handleAction(room.hostId, 'begin');
  const trio = g.teams.find((x) => x.ids.length === 3); const gone = trio.guesserId; const before = trio.card.w;
  leave(room, g, gone);
  assert.equal(g.phase, 'PLAY'); assert.notEqual(trio.guesserId, gone); assert.notEqual(trio.card.w, before); assert.equal(g.getPrivateStateFor(trio.guesserId).cards[g.teams.indexOf(trio)], null);
  g.cleanup();
});
