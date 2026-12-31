import test from 'node:test';
import assert from 'node:assert/strict';
import { WerewolfGame } from '../src/games/werewolf/WerewolfGame.js';
import { ROLES, SPECIAL_ROLES, suggestComposition } from '../src/games/werewolf/roles.js';
import { historyStore } from '../src/history/history.js';
import { makeRoom } from './helpers.js';

historyStore.add = () => {}; // rien sur le disque pendant les tests

/** Partie avec des rôles imposés, dans l'ordre de la table. */
function setup(roles, options = {}) {
  const { room, ids } = makeRoom(roles.length);
  const g = new WerewolfGame(room, { wolves: 1, roles: [], mayor: false, ...options });
  room.gameInstance = g;
  g.start(); g.clearAllTimers();
  g.seats = [...ids];
  g.assignments = new Map(ids.map((id, i) => [id, roles[i]]));
  return { g, ids, room };
}
/** Avance jusqu'à une étape de nuit. */
function goTo(g, step) {
  if (g.phase !== 'NIGHT') g._beginNight();
  for (let i = 0; g.step !== step; i++) { assert.ok(i < 20 && g.phase === 'NIGHT', `étape ${step} introuvable`); g._endStep(); }
}
const endNight = (g) => { while (g.phase === 'NIGHT') g._endStep(); g.clearAllTimers(); };
const V = 'villageois'; const L = 'loup_garou';

test("l'Ancien résiste une fois aux loups", () => {
  const { g, ids } = setup([L, 'ancien', V, V, V]);
  goTo(g, 'WOLVES'); g.handleAction(ids[0], 'wolfVote', { targetId: ids[1] }); endNight(g);
  assert.ok(g.alive.has(ids[1])); assert.equal(g.morning.deaths.length, 0);
  g._beginNight(); goTo(g, 'WOLVES'); g.handleAction(ids[0], 'wolfVote', { targetId: ids[1] }); endNight(g);
  assert.ok(!g.alive.has(ids[1])); assert.equal(g.powersLost, false);
});

test("l'Ancien tué par le village : plus de pouvoirs", () => {
  const { g, ids } = setup([L, 'ancien', 'voyante', 'chasseur', V, V]);
  g._startDebate(); g._execute(ids[1], false); g.clearAllTimers();
  assert.equal(g.powersLost, true); assert.equal(g.getPrivateStateFor(ids[2]).powerless, true);
  goTo(g, 'SEER'); g.handleAction(ids[2], 'seer', { targetId: ids[0] });
  assert.equal(g.seerHistory.length, 0);
  endNight(g); g._execute(ids[3], false);
  assert.equal(g.pendingHunters.length, 0); g.clearAllTimers();
});

test("l'idiot est gracié une fois et ne vote plus", () => {
  const { g, ids } = setup([L, 'idiot', V, V, V]);
  g.mayorId = ids[1];
  g._startDebate(); g._execute(ids[1], false); g.clearAllTimers();
  assert.ok(g.alive.has(ids[1])); assert.equal(g.mayorId, null); assert.equal(g.pendingSuccession, ids[1]);
  assert.equal(g.getPublicState().players[1].role, 'idiot');
  g.pendingSuccession = null; g._startDebate();
  g.handleAction(ids[1], 'vote', { targetId: ids[0] });
  assert.equal(g.votes.size, 0);
  for (const i of [0, 2, 3, 4]) g.handleAction(ids[i], 'vote', { targetId: 'none' });
  assert.ok(g.allVotedAt, "le vote de l'idiot n'est pas attendu");
  g._execute(ids[1], false); assert.ok(!g.alive.has(ids[1])); g.clearAllTimers();
});

test('le renard flaire ses voisins et perd son flair', () => {
  const { g, ids } = setup([L, V, V, V, 'renard', V]);
  goTo(g, 'FOX'); g.handleAction(ids[4], 'fox', { targetId: ids[1] });
  assert.equal(g.foxHistory[0].wolf, true); assert.equal(g.foxLost, false);
  endNight(g); goTo(g, 'FOX'); g.handleAction(ids[4], 'fox', { targetId: ids[3] });
  assert.equal(g.foxHistory[1].wolf, false); assert.equal(g.foxLost, true); g.clearAllTimers();
});

test('le corbeau donne deux voix, une nuit seulement, et pas au second tour', () => {
  const { g, ids } = setup([L, 'corbeau', V, V, V]);
  goTo(g, 'RAVEN'); g.handleAction(ids[1], 'raven', { targetId: ids[2] }); endNight(g);
  assert.equal(g.getPublicState().raven, ids[2]);
  g._startDebate();
  assert.equal(g._weightedTally().get(ids[2]), 2);
  g.voteRound = 'runoff'; assert.equal(g._weightedTally().size, 0);
  g._beginNight(); assert.equal(g.ravenTarget, null); g.clearAllTimers();
});

test("l'ours grogne à côté d'un loup, en sautant les morts", () => {
  const { g, ids } = setup([L, V, 'montreur_ours', V, V, V]);
  goTo(g, 'WOLVES'); g.handleAction(ids[0], 'wolfVote', { targetId: ids[1] }); endNight(g);
  assert.equal(g.morning.bear, true);
  const b = setup([L, V, 'montreur_ours', V, V, V]); goTo(b.g, 'WOLVES'); endNight(b.g);
  assert.equal(b.g.morning.bear, false);
});

test('le joueur de flûte gagne seul quand tous sont envoûtés', () => {
  const { g, ids } = setup([L, 'joueur_flute', V, V, V]);
  goTo(g, 'PIPER'); g.handleAction(ids[1], 'piper', { targetIds: [ids[0], ids[2]] });
  assert.deepEqual(g.getPrivateStateFor(ids[3]).charmed, undefined);
  endNight(g); goTo(g, 'PIPER'); g.handleAction(ids[1], 'piper', { targetIds: [ids[3], ids[4]] });
  endNight(g); g._aftermath(() => assert.fail('la partie devait finir'));
  assert.deepEqual(g.result, { winner: 'piper', winners: [ids[1]] });
});

test('aucun rôle ne fuite dans l\'état public', () => {
  const { g } = setup([L, 'ancien', 'idiot', 'renard', 'corbeau', 'joueur_flute', V]);
  goTo(g, 'WOLVES');
  assert.ok(g.getPublicState().players.every((p) => p.role === null));
  assert.equal(g.getPublicState().charmed, undefined); g.clearAllTimers();
});

test('compositions conseillées valides de 5 à 18 joueurs', () => {
  for (let n = 5; n <= 18; n++) {
    const c = suggestComposition(n); const w = c.wolves + (c.roles.includes('loup_blanc') ? 1 : 0);
    assert.ok(c.wolves + c.roles.length <= n && w < n - w, `${n} joueurs`);
    assert.ok(c.roles.every((r) => SPECIAL_ROLES.includes(r) && ROLES[r]));
  }
});

test('400 parties au hasard se terminent toutes', () => {
  const wins = {};
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  for (let k = 0; k < 400; k++) {
    const n = 5 + (k % 14); const { room, ids } = makeRoom(n);
    const c = k % 2 ? suggestComposition(n) : { wolves: 1, roles: [...SPECIAL_ROLES].sort(() => Math.random() - 0.5).slice(0, Math.min(n - 2, SPECIAL_ROLES.length)) };
    const g = new WerewolfGame(room, { ...c, mayor: k % 3 > 0 }); room.gameInstance = g; g.start();
    if (!g.assignments.size) continue;
    let guard = 0;
    while (g.phase !== 'GAME_OVER') {
      assert.ok(guard++ < 3000, `partie bloquée en ${g.phase}/${g.step}`);
      const alive = [...g.alive];
      for (const id of ids) {
        const t = { targetId: pick(alive) };
        if (g.phase === 'NIGHT') {
          const free = alive.filter((x) => x !== id && !g.charmed.has(x));
          const a = { CUPIDON: ['cupid', { targetIds: [alive[0], alive[1]] }], GUARD: ['guard', t], WOLVES: ['wolfVote', t], WHITE_WOLF: ['whiteWolf', t], SEER: ['seer', t], FOX: ['fox', t], WITCH: ['witch', { heal: Math.random() < 0.3, killId: Math.random() < 0.3 ? t.targetId : null }], RAVEN: ['raven', t], PIPER: ['piper', { targetIds: free.slice(0, 2) }] }[g.step];
          if (a) g.handleAction(id, a[0], a[1]);
        } else if (g.phase === 'DEBATE') g.handleAction(id, 'vote', t);
        else if (g.phase === 'RUNOFF') g.handleAction(id, 'vote', { targetId: pick(g.candidates) });
        else if (g.phase === 'HUNTER') g.handleAction(id, 'hunter', t);
        else if (g.phase === 'SUCCESSION') g.handleAction(id, 'succession', t);
        else if (g.phase === 'TIEBREAK') g.handleAction(id, 'tiebreak', { targetId: pick(g.candidates) });
        g.getPrivateStateFor(id);
      }
      if (g.phase === 'GAME_OVER') break;
      g.getPublicState();
      const fn = g._stepFn; g.clearAllTimers(); fn();
    }
    wins[g.result.winner] = (wins[g.result.winner] || 0) + 1;
    g.cleanup();
  }
  assert.ok(wins.village && wins.wolves && wins.piper, JSON.stringify(wins));
});

test('le chasseur mort ne voit pas les cartes avant d\'avoir tiré', () => {
  const { g, ids } = setup([L, 'chasseur', V, V, V, V], { mayor: true }); g.mayorId = ids[1];
  goTo(g, 'WOLVES'); g.handleAction(ids[0], 'wolfVote', { targetId: ids[1] }); endNight(g);
  assert.equal(g.phase, 'MORNING'); const ghost = () => g.getPrivateStateFor(ids[1]).ghost;
  assert.equal(ghost(), undefined, 'au matin'); g._stepFn(); assert.equal(g.phase, 'HUNTER'); assert.equal(ghost(), undefined, 'au moment de tirer');
  g.handleAction(ids[1], 'hunter', { targetId: ids[2] }); assert.equal(g.phase, 'SUCCESSION'); assert.equal(ghost(), undefined, 'au moment de choisir le maire');
  g.handleAction(ids[1], 'succession', { targetId: ids[3] }); assert.ok(ghost(), 'ensuite il voit tout'); g.clearAllTimers();
});
