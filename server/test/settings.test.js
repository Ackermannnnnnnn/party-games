import test from 'node:test';
import assert from 'node:assert/strict';
import { historyStore } from '../src/history/history.js';
import { GAMES } from '../src/games/registry.js';
import { SETTINGS, itemsOf } from '../../client/src/games/settings.js';
import { cardsForMode } from '../src/games/mimes/playable.js';
import { listCategories } from '../src/games/mimes/words.js';
import { wordAt } from '../src/games/cemantix/semantic.js';
import { makeRoom } from './helpers.js';

const saved = [];
historyStore.add = (r) => saved.push(r);
const setup = (id, n, opts = {}, together = false) => { const r = makeRoom(n); r.room.together = together; r.room.startGame(GAMES[id], opts); return { ...r, g: r.room.gameInstance }; };
const clean = (id, raw) => { const { room } = makeRoom(4); const g = new GAMES[id](room, {}); const o = g._clean(raw); g.cleanup(); return o; };
const time = (t) => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_700_000_000_000 });

test('Réglages : le téléphone et le serveur sont d\'accord', () => {
  for (const [id, spec] of Object.entries(SETTINGS)) {
    const Game = GAMES[id];
    assert.ok(Game, id);
    const def = clean(id, {});
    for (const [k, v] of Object.entries(spec.defaults)) if (k !== 'decks') assert.deepEqual(def[k], v, `${id}.${k} : valeur de départ`);
    const keys = spec.fields.map((f) => f.k);
    assert.equal(new Set(keys).size, keys.length, id);
    for (const f of spec.fields) {
      assert.ok(f.label && f.k in spec.defaults, `${id}.${f.k}`);
      const items = itemsOf(f, { n: 5, together: false });
      assert.ok(items.some(([v]) => v === spec.defaults[f.k]), `${id}.${f.k} : la valeur de départ est proposée`);
      for (const [v] of items) assert.deepEqual(clean(id, { [f.k]: v })[f.k], v, `${id}.${f.k} = ${v}`);
      // valeur inventée : jamais gardée telle quelle
      assert.notDeepEqual(clean(id, { [f.k]: 'n\'importe quoi' })[f.k], 'n\'importe quoi', `${id}.${f.k}`);
    }
    // ce qui se change pendant la partie est le même des deux côtés (hors réglages qui n'ont pas de bouton)
    const live = spec.fields.filter((f) => f.live).map((f) => f.k);
    for (const k of live) assert.ok(Game.live.includes(k), `${id}.${k} : pas modifiable en jeu côté serveur`);
    for (const f of spec.fields) if (!f.live) assert.ok(!Game.live.includes(f.k), `${id}.${f.k} : modifiable en jeu mais sans bouton`);
  }
});

test('Réglages en cours de partie : seuls les réglages prévus changent, et ils restent pour la suite', () => {
  const { room, g, sent } = setup('mimes', 4, {}, true);
  assert.deepEqual(room.tune({ turnSec: 90, teams: 4, modes: ['mime'], oral: true, constructor: 1 }), { turnSec: 90 });
  assert.equal(g.options.teams, 2); assert.equal(g.options.modes.length, 3);
  assert.equal(room.gameOptions.mimes.turnSec, 90);
  sent.length = 0;
  assert.deepEqual(room.tune({ turnSec: 90 }), {}); assert.equal(sent.length, 0); // rien n'a changé : on n'envoie rien
  assert.deepEqual(room.tune({ turnSec: 'x' }), { turnSec: 45 });
  g.cleanup();
  for (const [id, Game] of Object.entries(GAMES)) for (const k of Game.live) assert.ok(k in clean(id, {}), `${id}.${k}`);
});

test('Mimes : passes limitées, faute à −1, passages, celui qui joue valide', () => {
  const { g, ids } = setup('mimes', 4, { passes: 1, faults: 'moins', laps: 2, modes: ['mime'], bonus: 30 }, true);
  g.handleAction(ids[0], 'begin');
  assert.equal(g.turnsTotal, 8); assert.equal(g.turnMs, 75_000);
  g.handleAction(g.actorId, 'go');
  const judge = g.judges().find((id) => id !== g.actorId);
  const press = (type) => g.handleAction(judge, type, { no: g.cardNo });
  press('found'); press('pass'); const no = g.cardNo; press('pass');
  assert.equal(g.cardNo, no); assert.equal(g.getPublicState().passesLeft, 0);
  press('fault'); assert.equal(g.scores[g.turnTeam][0], 0);
  g._phaseAt = 0; const team = g.turnTeam; g.handleAction(ids[0], 'skip');
  g.handleAction(ids[0], 'fix', { i: 2 }); assert.equal(g.scores[team][0], 2); // la faute devient un point : +2
  g.handleAction(ids[0], 'fix', { i: 2 }); assert.equal(g.scores[team][0], 0);
  g.tune({ judge: 'joueur' });
  g.handleAction(g.actorId, 'go');
  assert.deepEqual(g.judges(), [g.actorId]);
  const other = ids.find((id) => g.team.get(id) !== g.turnTeam);
  assert.equal(g.getPrivateStateFor(other).card, null); // l'équipe d'en face peut chercher aussi
  assert.ok(g.getPrivateStateFor(g.actorId).card);
  g.cleanup();
});

test('Mimes : cartes adaptées aux bruitages, aux statues et à la sorte choisie', () => {
  for (const m of ['bruit', 'statue', 'mime']) assert.ok(cardsForMode(m).length > 150, m);
  assert.ok(!cardsForMode('bruit').some((c) => /^Lire|^Compter/.test(c.w)));
  assert.ok(cardsForMode('decrire', [], 'simple').every((c) => !/\s/.test(c.w)));
  assert.ok(cardsForMode('mime', [], 'phrase').every((c) => /\s/.test(c.w)));
  for (const m of ['decrire', 'mot', 'mime', 'bruit', 'statue']) for (const k of ['simple', 'phrase']) for (const { id } of listCategories()) assert.ok(cardsForMode(m, [id], k).length >= 10, `${m} ${id} ${k}`);
});

test('Qui suis-je : l\'équipe d\'en face choisit la carte', () => {
  const { g } = setup('quisuisje', 4, { picker: 'adverse' }, true);
  assert.equal(g.phase, 'PREP'); assert.equal(g.masterId, null);
  const [a, b] = g.teams;
  const picker = b.ids[0];
  assert.deepEqual(g.getPrivateStateFor(picker).picks, [0]);
  assert.equal(g.getPrivateStateFor(picker).cards[1], null); // jamais la carte de sa propre équipe
  g.handleAction(picker, 'setCard', { t: 1, w: 'Triche' }); assert.notEqual(b.card.w, 'Triche');
  g.handleAction(picker, 'setCard', { t: 0, w: 'Le facteur' }); assert.equal(a.card.w, 'Le facteur');
  g.handleAction(picker, 'pickDone'); assert.equal(g.phase, 'PREP');
  g.handleAction(a.ids[1], 'pickDone'); assert.equal(g.phase, 'READY');
  assert.ok(!JSON.stringify(g.getPublicState()).includes('Le facteur'));
  g.cleanup();
});

test('Qui suis-je réunis : indices et durée réglables, catégorie cachée', (t) => {
  time(t);
  const { g, ids } = setup('quisuisje', 4, { hints: 'rapide', maxSec: 0, showKind: false, swaps: 0 }, true);
  g.handleAction(ids[0], 'go'); const [a, b] = g.teams; const foe = (x) => x.ids.find((id) => id !== x.guesserId);
  assert.equal(g.getPublicState().teams[0].kind, null); assert.equal(g.getPublicState().teams[0].swapsLeft, 0);
  t.mock.timers.tick(79_400); assert.equal(a.hint, 1);
  t.mock.timers.tick(101_000); assert.equal(a.hint, 3); assert.equal(b.hint, 0);
  t.mock.timers.tick(3_600_000); assert.equal(g.phase, 'PLAY'); // sans limite
  g.handleAction(foe(a), 'answer', { t: 0, v: 'found' });
  g.tune({ hints: 'normal' }); assert.deepEqual(g._hintTimes(), [144_000, 192_000]); // « peu » : rien avant la moitié du temps
  g.tune({ hints: 'aucun', maxSec: 180 });
  g.handleAction(ids[0], 'go'); assert.equal(g.getPublicState().teams[1].nextHint, null);
  t.mock.timers.tick(180_100); assert.equal(g.phase, 'RESULT'); assert.equal(b.hint, 0); assert.equal(b.state, 'lost');
  g.cleanup();
});

test('Sur le front : temps gagné, passes limitées et payantes', (t) => {
  time(t);
  const { g } = setup('front', 3, { turnSec: 30, bonus: 5, malus: true, passes: 1 }, true);
  g.handleAction(g.holderId, 'go'); t.mock.timers.tick(3600);
  const mark = (ok) => g.handleAction(g.holderId, 'mark', { ok, no: g.cardNo });
  const end = g.endsAt; mark(true); assert.equal(g.endsAt, end + 5000);
  mark(false); mark(false); assert.equal(g.list.length, 2); assert.equal(g.scores.get(g.holderId), 0);
  t.mock.timers.tick(30_500); assert.equal(g.phase, 'TURN'); t.mock.timers.tick(5000); assert.equal(g.phase, 'RECAP');
  g.handleAction(g.holderId, 'fix', { i: 1 }); assert.equal(g.scores.get(g.holderId), 2);
  g.cleanup();
});

test('Action ou vérité : tirage au hasard, refus payant, sans fin', (t) => {
  time(t);
  const { g } = setup('verite', 3, { choice: 'action', refusal: 2, turns: 0, spin: false, swaps: 3 });
  for (let k = 0; k < 60; k++) {
    t.mock.timers.tick(1000); assert.equal(g.phase, 'PROMPT'); assert.equal(g.kind, 'action');
    if (!k) for (let i = 0; i < 5; i++) g.handleAction(g.playerId, 'another');
    if (!k) assert.equal(g.swaps, 3);
    g.handleAction(g.playerId, 'done', { ok: false });
  }
  assert.equal([...g.stats.values()].reduce((s, x) => s + x.score, 0), -120);
  g.cleanup();
});

test('Bluff et Qui de nous : points réglables, vote à contre-courant, votes cachés', () => {
  const b = setup('bluff', 3, { truthPts: 3, trapPts: 2, fill: 0 });
  b.ids.forEach((id, i) => b.g.handleAction(id, 'lie', { text: ['zèbre volant', 'caillou mou', 'pluie sèche'][i] }));
  assert.equal(b.g.choices.length, 4);
  const truth = b.g.choices.findIndex((c) => c.truth); const trap = b.g.choices.findIndex((c) => c.by.includes(b.ids[0]));
  b.g.handleAction(b.ids[0], 'vote', { i: truth }); b.g.handleAction(b.ids[1], 'vote', { i: trap }); b.g.handleAction(b.ids[2], 'vote', { i: trap });
  assert.equal(b.g.scores.get(b.ids[0]), 7); b.g.cleanup();
  const q = setup('quidenous', 4, { mode: 'qui', self: false, open: false, scoring: 'minorite' });
  q.g.handleAction(q.ids[0], 'vote', { v: q.ids[0] }); assert.equal(q.g.votes.size, 0);
  q.g.handleAction(q.ids[0], 'vote', { v: q.ids[1] }); q.g.handleAction(q.ids[2], 'vote', { v: q.ids[1] }); q.g.handleAction(q.ids[3], 'vote', { v: q.ids[1] }); q.g.handleAction(q.ids[1], 'vote', { v: q.ids[2] });
  assert.deepEqual(q.ids.map((id) => q.g.scores.get(id)), [0, 1, 0, 0]);
  assert.deepEqual(q.g.getPublicState().result.votes, {}); q.g.cleanup();
});

test('Dés : on perd l\'écart, « Pile ! » fait perdre les autres', () => {
  const { g } = setup('des', 3, { dice: 4, loss: 'ecart', gain: 'autres' });
  const [a, b, c] = g.order;
  const roll = () => { g.dice = new Map([[a, [2, 2, 3, 4]], [b, [3, 3, 4, 5]], [c, [5, 5, 6, 6]]]); };
  roll(); g.handleAction(a, 'bid', { count: 6, face: 2 }); g.handleAction(b, 'liar');
  assert.equal(g.count.get(a), 0); assert.equal(g.result.lost, 4); assert.ok(g.result.eliminated); // 6 annoncés, 2 réels
  g.handleAction(a, 'next'); g.cleanup();
  const h = setup('des', 3, { dice: 3, gain: 'autres' }).g; const [x, y, z] = h.order;
  h.dice = new Map([[x, [2, 2, 3]], [y, [3, 4, 4]], [z, [5, 5, 6]]]);
  h.handleAction(x, 'bid', { count: 2, face: 2 }); h.handleAction(y, 'exact');
  assert.deepEqual([x, y, z].map((id) => h.count.get(id)), [2, 3, 2]); h.cleanup();
});

test('Dessine, devine : mots au choix, arrêt au premier, défi sans retour', (t) => {
  time(t);
  const { g } = setup('dessin', 4, { choices: 1, stop: 'premier', tools: 'trait' });
  assert.equal(g.choices.length, 1); t.mock.timers.tick(4000); assert.equal(g.phase, 'DRAW');
  const op = { c: '#000000', w: 5, p: [1, 1, 50, 50] };
  g.handleAction(g.drawerId, 'op', { key: g.key, op }); g.handleAction(g.drawerId, 'set', { key: g.key, ops: [] });
  assert.equal(g.ops.length, 1);
  g.handleAction(g._guessers()[0], 'guess', { text: g.word }); assert.equal(g.phase, 'REVEAL');
  assert.equal(setup('dessin', 2, { hints: true }).g.options.hints, 1); // ancien réglage oui/non
  g.cleanup();
});

test('Codenames à trois : tous contre le jeu, victoire et défaite', () => {
  const { g, ids, room } = setup('codenames', 3, { grid: 20, assassins: 2 });
  assert.equal(g.coop, true); assert.equal(g.phase, 'TEAMS'); assert.ok(g._teamsReady());
  g.handleAction(ids[1], 'joinTeam', { team: 'red', role: 'spy' });
  assert.equal(g._spyOf('red'), ids[1]); assert.equal(g._agentsOf('red').length, 2);
  g.handleAction(ids[0], 'startRound');
  assert.equal(g.board.length, 20); assert.equal(g.board.filter((c) => c.color === 'assassin').length, 2); assert.equal(g._remaining('red'), 8);
  // un tour raté : le jeu découvre une de ses cartes, et c'est de nouveau à nous
  const clue = () => g.handleAction(g._spyOf('red'), 'giveClue', { word: 'zzzz', count: 1 });
  clue(); g.handleAction(g._agentsOf('red')[0], 'endTurn');
  assert.equal(g._remaining('blue'), 6); assert.equal(g.turn.team, 'red'); assert.ok(g.getPublicState().rival);
  // on trouve tout
  g.handleAction(g._spyOf('red'), 'giveClue', { word: 'zzzz', count: 'inf' });
  g.board.forEach((c, i) => { if (c.color === 'red') g.handleAction(g._agentsOf('red')[0], 'reveal', { index: i }); });
  assert.equal(g.winner, 'red');
  // nouvelle grille : l'espion change ; puis on laisse gagner le jeu
  const spy = g._spyOf('red'); g.handleAction(ids[0], 'newBoard'); assert.notEqual(g._spyOf('red'), spy);
  for (let k = 0; k < 20 && g.phase === 'PLAYING'; k++) { clue(); g.handleAction(g._agentsOf('red')[0], 'endTurn'); }
  assert.equal(g.phase, 'GAME_OVER'); assert.equal(g.winner, 'blue'); assert.equal(g.reason, 'RIVAL');
  assert.equal(saved.at(-1).winnerIds?.length || 0, 0);
  room.players.delete(ids[2]); g.onPlayerLeft(ids[2]); g.handleAction(ids[0], 'newBoard'); assert.equal(g.phase, 'PLAYING'); // encore jouable à deux
  g.cleanup();
});

test('Codenames : de quatre à trois, la partie devient coopérative ; à quatre, on refait deux équipes', () => {
  const { g, ids, room, sent } = setup('codenames', 4);
  assert.equal(g.coop, false); g.handleAction(ids[0], 'randomTeams'); g.handleAction(ids[0], 'startRound');
  const gone = ids.find((id) => id !== ids[0]);
  const p = room.players.get(gone); room.players.delete(gone); g.onPlayerLeft(gone);
  assert.equal(g.phase, 'TEAMS'); assert.ok(g.coop && g._teamsReady());
  assert.ok(sent.some((m) => m.event === 'room:notice' && /contre le jeu/.test(m.data.message)));
  g.handleAction(ids[0], 'startRound'); assert.equal(g.phase, 'PLAYING');
  room.players.set(gone, p); g.onPlayerJoinedMidGame(gone); assert.equal(g._member(gone).team, 'red'); // il joue tout de suite avec les autres
  g._finish('red', 'ALL_FOUND'); g.handleAction(ids[0], 'newBoard');
  assert.equal(g.phase, 'TEAMS'); assert.equal(g.coop, false);
  g.cleanup();
});

test('Cémantix : mots offerts de plus en plus proches, premier arrivé', (t) => {
  time(t);
  const { g, ids } = setup('cemantix', 2, { hintMin: 1, stop: 'premier' });
  for (let k = 0; k < 3; k++) t.mock.timers.tick(60_000);
  assert.equal(g.hints.length, 3); assert.ok(g.hints[2].progress > g.hints[0].progress);
  g.tune({ hintMin: 0 }); assert.equal(g.nextHintAt, null); t.mock.timers.tick(600_000); assert.equal(g.hints.length, 3);
  assert.ok(!g.hints.some((h) => h.progress === 1000));
  g.handleAction(ids[0], 'guess', { word: wordAt(g.secret) }); assert.equal(g.phase, 'REVEAL'); assert.equal(g.revealReason, 'FIRST');
  g.cleanup();
});

test('BombParty : mots trop courts, bombe au hasard, mèche qui raccourcit', (t) => {
  time(t);
  const { g } = setup('bombparty', 4, { minLen: 6, order: 'hasard', shrink: true, lives: 8, fuse: 'court', bonus: false });
  t.mock.timers.tick(3100); g.syllable = 'cha';
  g.handleAction(g.holderId, 'submitWord', { word: 'chat' }); assert.equal(g.lastEvent.reason, 'SHORT');
  const h = g.holderId; g.handleAction(h, 'submitWord', { word: 'chapeau' }); assert.notEqual(g.holderId, h);
  assert.deepEqual(g.getPublicState().bonusLetters, []);
  g.booms = 20; g._newBomb(); assert.ok(g.fuseEndsAt - Date.now() <= 14_000 * 0.45 + 1);
  g.cleanup();
});

test('Quiz : malus, vies en Battle Royale, passage à la main', (t) => {
  time(t);
  const { g, ids } = setup('quiz', 3, { battleRoyaleMode: true, lives: 2, malus: 50, revealSec: 0, speed: false, streak: false, nbQuestions: 10 });
  t.mock.timers.tick(3600);
  const answer = (id, ok) => { const q = g.questions[g.currentIdx]; g.handleAction(id, 'answer', { idx: ok ? q.correct : (q.correct + 1) % q.answers.length }); };
  answer(ids[0], true); answer(ids[1], true); answer(ids[2], false); t.mock.timers.tick(800);
  assert.equal(g.phase, 'REVEAL'); assert.equal(g.scores.get(ids[0]), g.scores.get(ids[1])); assert.equal(g.scores.get(ids[2]), 0);
  assert.equal(g._leaderboard().find((r) => r.playerId === ids[2]).lives, 1); assert.ok(!g.eliminatedIds.size);
  t.mock.timers.tick(3_600_000); assert.equal(g.phase, 'REVEAL'); g.handleAction(ids[0], 'next');
  const before = g.scores.get(ids[1]); answer(ids[0], true); answer(ids[1], false); answer(ids[2], false); t.mock.timers.tick(800);
  assert.equal(g.scores.get(ids[1]), before - 50); assert.ok(g.eliminatedIds.has(ids[2]) && !g.eliminatedIds.has(ids[1]));
  g.cleanup();
});

test('Petit Bac : seul à trouver, même réponse, bonus', (t) => {
  time(t);
  const { g, ids } = setup('petitbac', 3, { categoryIds: ['prenom', 'pays', 'animal'], solo: true, samePts: 0, fullBonus: 20, validationMode: 'auto', stopSec: 0 });
  t.mock.timers.tick(4100); const L = g.currentLetter; const cats = g.activeCategories.map((c) => c.id);
  const put = (id, i, v) => g.handleAction(id, 'submitAnswer', { category: cats[i], value: L + v });
  put(ids[0], 0, 'aaa'); put(ids[0], 1, 'bbb'); put(ids[0], 2, 'ccc'); put(ids[1], 1, 'bbb'); put(ids[1], 2, 'ddd');
  g.handleAction(ids[0], 'stopRound'); t.mock.timers.tick(10);
  assert.equal(g.phase, 'SCORING');
  assert.deepEqual(ids.map((id) => g.scores.get(id)), [15 + 0 + 10 + 20, 0 + 10, 0]);
  g.cleanup();
});

test('Imposteur : nombre de tours fixé, égalité revotée une fois', (t) => {
  time(t);
  const { g, ids } = setup('imposter', 4, { clueRounds: 2, tie: 'revote', revealSec: 15 }, true);
  t.mock.timers.tick(15_000); assert.equal(g.phase, 'DESCRIBE');
  for (let k = 0; k < 8; k++) { assert.equal(g.phase, 'DESCRIBE'); g.handleAction(g.speakingOrder[g.currentSpeakerIdx], 'spoke'); }
  assert.equal(g.phase, 'VOTE');
  const tie = () => ids.forEach((id, i) => g.handleAction(id, 'castVote', { targetId: ids[(i + 1) % 4] }));
  tie(); assert.equal(g.phase, 'VOTE'); assert.equal(g.votes.size, 0);
  tie(); assert.equal(g.phase, 'RESULTS'); assert.equal(g.lastResult.reason, 'TIE');
  g.cleanup();
});

test('Loup-Garou : première nuit calme, garde qui ne se protège pas', (t) => {
  time(t);
  const { g, ids } = setup('werewolf', 6, { wolves: 1, roles: ['garde', 'voyante'], calm: true, guardSelf: false, mayor: false }, true);
  ids.forEach((id) => g.handleAction(id, 'ready'));
  const steps = new Set();
  for (let k = 0; k < 400 && g.phase !== 'MORNING'; k++) { if (g.step) steps.add(g.step); t.mock.timers.tick(500);
    if (g.step === 'GUARD' && !g.guardDone) { const id = [...g.assignments].find(([, r]) => r === 'garde')[0]; g.handleAction(id, 'guard', { targetId: id }); assert.equal(g.guardDone, false); } }
  assert.ok(!steps.has('WOLVES') && steps.has('SEER')); assert.equal(g.morning.deaths.length, 0);
  g._beginNight(); assert.ok(g.queue.includes('WOLVES')); g.cleanup();
});

test('Liar\'s Bar : main, jokers et balles', () => {
  const { g } = setup('liarsbar', 4, { hand: 3, jokers: 4, bullets: 3 });
  const cards = [...g.hands.values()].flat(); assert.equal(cards.length, 12); assert.equal(cards.filter((c) => c.rank === 'J').length, 4);
  for (const r of g.revolvers.values()) assert.equal(r.bullets.size, 3);
  assert.ok(!JSON.stringify(g.getPublicState()).includes('bullets":[')); g.cleanup();
});
