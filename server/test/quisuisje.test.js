import test from 'node:test';
import assert from 'node:assert/strict';
import { historyStore } from '../src/history/history.js';
import { QuiSuisJeGame, formatFor, pairsFor, roundsFor } from '../src/games/quisuisje/QuiSuisJeGame.js';
import { cardsOf, listDecks } from '../src/games/quisuisje/cards.js';
import * as client from '../../client/src/games/quisuisje/plan.js';
import { makeRoom } from './helpers.js';

const saved = [];
historyStore.add = (r) => saved.push(r);
const setup = (n, opts = {}, together = false, plan = null) => {
  const r = makeRoom(n); r.room.together = together; if (plan !== null) r.room.teamPlans.quisuisje = plan;
  if (plan !== null) r.room.openBriefing(QuiSuisJeGame, opts);
  r.room.startGame(QuiSuisJeGame, opts); return { ...r, g: r.room.gameInstance };
};
const clock = (t) => t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
const mate = (team) => team.ids.find((id) => id !== team.guesserId);
const say = (g, i, v) => g.handleAction(mate(g.teams[i]), 'answer', { t: i, n: g.teams[i].q, v });
const leave = (room, g, id) => { room.players.delete(id); g.onPlayerLeft(id); };
const secret = (g) => g.teams.filter((x) => ['todo', 'play'].includes(x.state)).every((x) => !JSON.stringify(g.getPublicState()).includes(JSON.stringify(x.card.w)));

test('Qui suis-je : cartes et calculs identiques côté téléphone', () => {
  for (const d of listDecks()) assert.ok(d.count >= 15, `${d.id} ${d.count}`);
  assert.ok(!listDecks().some((d) => d.id === 'actions'));
  const all = cardsOf([]); assert.equal(new Set(all.map((c) => c.w.toLowerCase())).size, all.length); assert.ok(all.length > 300);
  for (const f of ['auto', 'fixe', 'tournant']) for (let n = 2; n <= 14; n++) for (const size of [1, 2, 3, 5]) for (const l of [1, 2, 3]) {
    assert.equal(client.formatFor(f), formatFor(f)); assert.equal(client.roundsFor(f, n, size, l), roundsFor(f, n, size, l));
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

test('Contre la montre à 4 : l\'autre équipe joue toujours, et gagne si elle est plus rapide', (t) => {
  clock(t);
  const { g, room } = setup(4, {}, true);
  assert.deepEqual([g.phase, g.fixed.map((m) => m.length), g.total], ['READY', [2, 2], 2]);
  assert.equal(g.turn, 0);
  const [A, B] = g.teams;
  g.handleAction(A.guesserId, 'answer', { t: 0, v: 'found' }); assert.equal(g.phase, 'READY', 'le chrono n\'est pas parti');
  g.handleAction(A.guesserId, 'go'); assert.equal(g.phase, 'PLAY');
  t.mock.timers.tick(50_000);
  g.handleAction(A.guesserId, 'answer', { t: 0, v: 'found' }); assert.equal(g.phase, 'PLAY', 'le devineur ne valide pas lui-même');
  g.handleAction(mate(A), 'answer', { t: 0, v: 'found' });
  // la première équipe a trouvé : la seconde passe, avec un temps à battre
  assert.deepEqual([g.phase, g.turn, g.getPublicState().toBeat], ['READY', 1, 50_000]);
  assert.ok(secret(g));
  t.mock.timers.tick(500_000); assert.equal(g.phase, 'READY', 'le chrono attend que l\'équipe soit prête');
  g.handleAction(mate(B), 'go'); t.mock.timers.tick(30_000);
  g.handleAction(mate(B), 'answer', { t: 1, v: 'found' });
  assert.equal(g.phase, 'RESULT');
  assert.deepEqual(g.result.rows.map((r) => [r.i, r.place, r.pts, r.ms]), [[1, 1, 2, 30_000], [0, 2, 1, 50_000]]);
  assert.deepEqual(g.points, [1, 2]);
  const first = g.teams.map((x) => x.guesserId);
  g.handleAction(room.hostId, 'next');
  assert.ok(g.teams.every((x, i) => x.guesserId !== first[i]), 'les rôles tournent');
  assert.equal(g.turn, 1, 'l\'autre équipe commence');
  // égalité aux points : le temps total départage
  for (const [i, sec] of [[1, 40], [0, 39]]) { g.handleAction(room.hostId, 'go'); t.mock.timers.tick(sec * 1000); say(g, i, 'found'); }
  assert.deepEqual([g.points, g.totals], [[3, 3], [89_000, 70_000]]);
  g.handleAction(room.hostId, 'next');
  assert.deepEqual([g.phase, g.winners()], ['GAME_OVER', [1]]);
  assert.equal(g.best.ms, 30_000);
  const rec = saved.at(-1); assert.equal(rec.game, 'quisuisje'); assert.ok(JSON.stringify(rec).includes('Manche 2') && JSON.stringify(rec).includes('30 s'));
  g.handleAction(room.hostId, 'restart'); assert.equal(g.phase, 'READY'); g.cleanup();
});

test('Contre la montre : temps écoulé, abandon, carte changée, « trouvé » annulé', (t) => {
  clock(t);
  const { g, room } = setup(4, { maxSec: 120, points: 'places' }, true);
  const [A, B] = g.teams;
  g.handleAction(room.hostId, 'go'); t.mock.timers.tick(20_000);
  g.handleAction(mate(A), 'answer', { t: 0, v: 'found' }); assert.equal(g.phase, 'READY');
  g.handleAction(mate(A), 'undo'); assert.deepEqual([g.phase, g.turn, A.state], ['PLAY', 0, 'play']); assert.equal(g.clock(A), 20_000);
  const w = A.card.w; g.handleAction(mate(A), 'swap', { t: 0 }); assert.notEqual(A.card.w, w); assert.equal(g.clock(A), 30_000, 'changer coûte dix secondes');
  g.handleAction(mate(A), 'swap', { t: 0 }); const c2 = A.card.w; g.handleAction(mate(A), 'swap', { t: 0 }); assert.equal(A.card.w, c2, 'deux fois, pas plus');
  t.mock.timers.tick(79_000); assert.equal(g.phase, 'PLAY'); t.mock.timers.tick(1_100);
  assert.deepEqual([g.phase, A.state, A.used], ['READY', 'lost', 120_000]);
  g.handleAction(mate(B), 'go'); t.mock.timers.tick(5_000); g.handleAction(B.guesserId, 'giveUp', { t: 1 });
  assert.equal(g.phase, 'RESULT'); assert.deepEqual(g.points, [0, 0]); assert.ok(g.result.rows.every((r) => r.place === null));
  g.handleAction(room.hostId, 'undo'); assert.equal(g.phase, 'RESULT', 'on n\'annule que « trouvé »');
  g.handleAction(room.hostId, 'next'); g.handleAction(room.hostId, 'go'); say(g, g.turn, 'found'); g.handleAction(room.hostId, 'go'); t.mock.timers.tick(9_000); say(g, g.turn, 'found');
  const before = [...g.points]; assert.equal(before.reduce((a, b) => a + b, 0), 3);
  g.handleAction(room.hostId, 'undo'); assert.deepEqual([g.phase, g.points], ['PLAY', [0, 0]]);
  t.mock.timers.tick(1_000); say(g, g.turn, 'found'); assert.deepEqual(g.points, before); assert.equal(g.result.rows[1].ms, 10_000);
  g.cleanup();
});

test('À la pendule : ton chrono ne tourne que quand c\'est à toi', (t) => {
  clock(t);
  for (const oral of [true, false]) {
    const { g, room } = setup(4, { pace: 'tour' }, oral);
    assert.deepEqual([g.phase, g.turn], ['PLAY', 0]);
    const [A, B] = g.teams;
    t.mock.timers.tick(10_000); say(g, 0, 'yes'); assert.equal(g.turn, 0, 'oui : il rejoue');
    g.handleAction(mate(A), 'answer', { t: 0, n: 0, v: 'no' }); assert.equal(g.turn, 0, 'double appui ignoré');
    t.mock.timers.tick(5_000); say(g, 0, 'no'); assert.deepEqual([g.turn, g.clock(A)], [1, 15_000]);
    t.mock.timers.tick(20_000); assert.deepEqual([g.clock(A), g.clock(B)], [15_000, 20_000]);
    say(g, 1, 'found'); assert.deepEqual([g.phase, g.turn], ['PLAY', 0], 'l\'autre équipe continue');
    t.mock.timers.tick(4_000); say(g, 0, 'no'); assert.equal(g.turn, 0, 'seule en jeu, elle garde la main');
    t.mock.timers.tick(500); say(g, 0, 'found');
    assert.deepEqual([g.phase, g.result.rows.map((r) => r.i)], ['RESULT', [0, 1]], '19,5 s contre 20 s');
    assert.deepEqual(g.points, [2, 1]);
    g.handleAction(room.hostId, 'next'); assert.equal(g.turn, 1);
    g.handleAction(room.hostId, 'stop'); assert.equal(g.result.reason, 'stop'); g.cleanup();
  }
});

test('Tous en même temps : on va au bout, classés à l\'arrivée', (t) => {
  clock(t);
  const { g, room } = setup(6, { pace: 'ensemble' }, true, 3);
  assert.deepEqual([g.phase, g.teams.length, g.getPublicState().turn], ['PLAY', 3, null]);
  t.mock.timers.tick(20_000); say(g, 2, 'found'); assert.equal(g.phase, 'PLAY');
  t.mock.timers.tick(20_000); say(g, 0, 'found'); assert.equal(g.phase, 'PLAY');
  t.mock.timers.tick(140_100); assert.equal(g.phase, 'RESULT');
  assert.deepEqual(g.result.rows.map((r) => [r.i, r.pts]), [[2, 3], [0, 2], [1, 0]]);
  g.handleAction(room.hostId, 'finish'); assert.equal(g.phase, 'GAME_OVER'); g.cleanup();
});

test('Équipes au choix : duos, trios, deux camps, chacun pour soi, de 2 à 10', () => {
  for (const [n, plan, sizes, total] of [[4, 2, [2, 2], 2], [5, 2, [2, 3], 3], [6, 2, [3, 3], 3], [6, 3, [2, 2, 2], 2], [9, 3, [3, 3, 3], 3], [10, 5, [2, 2, 2, 2, 2], 2], [10, 2, [5, 5], 5]]) {
    const { g, room } = setup(n, {}, true, plan);
    assert.deepEqual([g.fixed.map((m) => m.length).sort(), g.total], [sizes, total], `${n} joueurs, ${plan} équipes`);
    const guessers = new Set();
    for (let r = 0; r < total; r++) { g.teams.forEach((x) => guessers.add(x.guesserId)); while (g.phase !== 'RESULT') { g.handleAction(room.hostId, 'go'); say(g, g.turn, 'found'); } g.handleAction(room.hostId, 'next'); }
    assert.equal(g.phase, 'GAME_OVER'); assert.equal(guessers.size, n, 'tout le monde a deviné'); g.cleanup();
  }
  for (const n of [2, 3, 7]) {
    const { g, room } = setup(n, {}, true, 0);
    assert.deepEqual([g.solo, g.teams.length, g.total, g.phase], [true, n, 1, 'READY']);
    while (g.phase !== 'RESULT') { const x = g.teams[g.turn]; const o = g.order.find((id) => id !== x.guesserId); assert.ok(g.getPrivateStateFor(o).answer.includes(g.turn)); g.handleAction(room.hostId, 'go'); g.handleAction(o, 'answer', { t: g.turn, v: 'found' }); }
    assert.equal(g.ranking()[0].score, n); g.handleAction(room.hostId, 'next'); assert.equal(g.phase, 'GAME_OVER'); assert.deepEqual(g.winners(), []); g.cleanup();
  }
});

test("La carte reste secrète pour celui qui devine et pour l'écran", () => {
  for (const oral of [false, true]) {
    const { g, room } = setup(5, { format: 'tournant', pace: 'tour' }, oral);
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
    say(g, 0, 'found'); assert.ok(JSON.stringify(g.getPublicState()).includes('Zorglub Premier') && !JSON.stringify(g.getPublicState()).includes('Zorglub Second'));
    g.teams[1].used += 1000; say(g, 1, 'found');
    assert.deepEqual([...g.scores.values()].sort(), [0, 1, 1, 2, 2]);
    assert.equal(room.gameInstance, g); g.cleanup();
  }
});

test('Questions écrites à distance, et tout le monde peut répondre si on le veut', () => {
  const { g } = setup(4, { pace: 'tour', maxSec: 0 });
  const [A, B] = g.teams;
  g.handleAction(B.guesserId, 'ask', { text: 'Moi ?' }); assert.equal(B.pending, null);
  g.handleAction(A.guesserId, 'ask', { text: '  Est-ce que <b>je vole ?  ' }); assert.equal(A.pending.text, 'Est-ce que b je vole ?');
  g.handleAction(mate(B), 'answer', { t: 0, n: 0, v: 'yes' }); assert.equal(A.q, 0, "l'adversaire ne répond pas");
  say(g, 0, 'yes'); assert.deepEqual(A.log.at(-1), { v: 'yes', text: 'Est-ce que b je vole ?' }); assert.equal(A.pending, null);
  g.tune({ answerers: 'tous' }); g.handleAction(mate(B), 'answer', { t: 0, n: 1, v: 'no' }); assert.deepEqual([A.q, g.turn], [2, 1]);
  g.cleanup();
});

test('Départs et arrivées : la manche continue', () => {
  const y = setup(5, { format: 'tournant' });
  leave(y.room, y.g, y.g.masterId); assert.equal(y.g.phase, 'READY'); y.g.cleanup();
  // le devineur du trio s'en va : un coéquipier prend sa place, avec une autre carte
  const { g, room } = setup(5, {}, true); const trio = g.teams.find((x) => x.ids.length === 3); const i = g.teams.indexOf(trio); const gone = trio.guesserId; const before = trio.card.w;
  leave(room, g, gone); assert.notEqual(trio.guesserId, gone); assert.notEqual(trio.card.w, before); assert.equal(g.getPrivateStateFor(trio.guesserId).cards[i], null);
  // celui du duo aussi : son coéquipier devine, les autres répondent
  const duo = g.teams[1 - i]; leave(room, g, duo.guesserId); assert.equal(duo.ids.length, 1); assert.equal(duo.guesserId, duo.ids[0]);
  assert.ok(g._answers(duo, trio.ids[0]));
  while (g.phase !== 'RESULT') { g.handleAction(room.hostId, 'go'); g.handleAction(g.order.find((id) => id !== g.teams[g.turn].guesserId), 'answer', { t: g.turn, v: 'found' }); }
  g.handleAction(room.hostId, 'next'); assert.equal(g.phase, 'GAME_OVER', 'à trois, plus assez pour deux équipes'); g.cleanup();
  const z = setup(6, {}, true, 3); leave(z.room, z.g, z.g.teams[2].ids[0]); assert.equal(z.g.phase, 'READY'); z.g.cleanup();
});

test('Le maître du jeu anime sans jouer : il voit les cartes, les choisit et valide', () => {
  const r = makeRoom(5); const { room } = r; room.together = true; const gm = room.hostId;
  room.setWatching(gm, true); room.teamPlans.quisuisje = 2;
  room.openBriefing(QuiSuisJeGame, { picker: 'maitre' });
  assert.deepEqual([room._briefingState().seated.length, room._briefingState().teams.of[gm]], [4, undefined]);
  room.startGame(QuiSuisJeGame, { picker: 'maitre' }); const g = room.gameInstance;
  assert.deepEqual([g.phase, g.order.length, g.order.includes(gm)], ['PREP', 4, false]);
  const p = room._private(gm); assert.deepEqual([p.gm, p.watching, p.picks, p.cards.length], [true, true, [0, 1], 2]);
  room.act(gm, 'setCard', { t: 0, w: 'La voisine' }); room.act(gm, 'pickDone'); assert.equal(g.phase, 'READY');
  g._phaseAt = 0; room.act(gm, 'go'); assert.equal(g.phase, 'PLAY'); room.act(gm, 'answer', { t: 0, v: 'found' }); assert.equal(g.phase, 'READY');
  assert.equal(g.teams[0].card.w, 'La voisine');
  room.masterSees = false; assert.equal(room._private(gm).cards, undefined);
  g.cleanup();
});

test('200 parties au hasard vont au bout', () => {
  for (let k = 0; k < 200; k++) {
    const n = 2 + (k % 10); const plan = [null, 0, 2, 3, 5][k % 5];
    const { g, room } = setup(n, { format: k % 3 ? 'fixe' : 'tournant', pace: ['chrono', 'tour', 'ensemble'][k % 7 % 3], picker: ['app', 'adverse', 'maitre'][k % 4 % 3], laps: 1 + (k % 2) }, k % 2 === 0, plan);
    let steps = 0;
    while (g.phase !== 'GAME_OVER' && steps++ < 4000) {
      assert.ok(secret(g) || g.phase === 'RESULT', `secret ${k}`);
      if (g.phase === 'PREP') { if (steps % 2 && g.masterId) g.handleAction(g.masterId, 'ready'); else for (const id of g.order) g.handleAction(id, 'pickDone'); if (g.phase === 'PREP') g.handleAction(room.hostId, 'ready'); }
      else if (g.phase === 'RESULT') g.handleAction(room.hostId, 'next');
      else if (g.phase === 'READY') g.handleAction(room.hostId, 'go');
      else {
        if (k % 4 === 3 && steps === 12 && room.players.size > 5) { leave(room, g, [...room.players.keys()].at(-1)); continue; }
        const i = g.turn === null || g.options.pace === 'ensemble' ? Math.floor(Math.random() * g.teams.length) : g.turn; const x = g.teams[i];
        const by = [...room.players.keys()].find((id) => g._answers(x, id));
        const v = ['yes', 'no', 'no', 'found', 'giveUp'][Math.floor(Math.random() * 5)];
        if (v === 'giveUp') g.handleAction(room.hostId, 'giveUp', { t: i }); else g.handleAction(by, 'answer', { t: i, n: x.q, v });
      }
    }
    assert.equal(g.phase, 'GAME_OVER', `partie ${k}`);
    g.cleanup();
  }
});
