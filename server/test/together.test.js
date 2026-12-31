import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../src/games/registry.js';
import { historyStore } from '../src/history/history.js';
import { http as deezer } from '../src/games/blindtest/deezer.js';
import { BombPartyGame } from '../src/games/bombparty/BombPartyGame.js';
import { BlindTestGame } from '../src/games/blindtest/BlindTestGame.js';
import { MimesGame } from '../src/games/mimes/MimesGame.js';
import { FrontGame } from '../src/games/front/FrontGame.js';
import { VeriteGame, secondsIn } from '../src/games/verite/VeriteGame.js';
import { CATEGORIES } from '../src/games/mimes/words.js';
import { PROMPTS } from '../src/games/verite/prompts.js';
import { TV_ID } from '../src/core/together.js';
import { createTilt, facing } from '../../client/src/games/front/tiltMath.js';
import { makeRoom } from './helpers.js';

historyStore.add = () => {};
deezer.fetch = async () => { throw new Error('pas de réseau pendant les tests'); };

const lastScreen = (sent) => sent.filter((m) => m.target === 'tele' && m.event === 'game:state').at(-1)?.data;

test("l'écran n'est pas un joueur et active le mode Réunis", () => {
  const { room, sent, players } = makeRoom(4);
  assert.equal(room.speakerId, players[0].id);
  room.addScreen('tele');
  assert.deepEqual([room.together, room.toPublicState().screens, room.players.size, room.speakerId], [true, 1, 4, TV_ID]);
  room.startGame(GAMES.codenames, {});
  assert.deepEqual(Object.keys(lastScreen(sent).private).sort(), ['screen', 'spectator']);
  room.removeScreen('tele');
  assert.equal(room.speakerId, players[0].id);
  room.gameInstance.cleanup();
});

test('réglages forcés seulement en mode Réunis', () => {
  const { room } = makeRoom(4);
  room.startGame(GAMES.imposter, { clueMode: 'ecrit' });
  assert.equal(room.gameInstance.options.clueMode, 'ecrit'); room.gameInstance.cleanup();
  room.gameInstance = null; room.setTogether(true);
  room.startGame(GAMES.imposter, { clueMode: 'ecrit' });
  assert.equal(room.gameInstance.options.clueMode, 'oral'); room.gameInstance.cleanup();
});

test("l'écran ne reçoit aucun secret : rôles, mots, personnages", () => {
  const cases = { imposter: {}, werewolf: { wolves: 1, roles: ['voyante'] }, whoisit: { mode: 'postit' }, codenames: {} };
  for (const [id, opts] of Object.entries(cases)) {
    const { room, sent, ids } = makeRoom(6);
    room.addScreen('tele'); room.startGame(GAMES[id], opts);
    const g = room.gameInstance;
    if (id === 'codenames') { g.handleAction(ids[0], 'randomTeams'); g.handleAction(ids[0], 'startRound'); }
    const text = JSON.stringify(lastScreen(sent));
    const secrets = { imposter: () => [g.civilWord, g.imposterWord], werewolf: () => ['"role":"loup_garou"', '"role":"voyante"'], whoisit: () => ['"secrets":{"'], codenames: () => ['"color":"assassin"', '"key"'] }[id]();
    for (const s of secrets) assert.ok(s && !text.includes(s), `${id} : ${s}`);
    g.cleanup();
  }
});

test('BombParty à voix haute : mot dit, puis refusé par la moitié des autres', () => {
  const { room, ids } = makeRoom(4);
  room.together = true; room.startGame(BombPartyGame, { check: 'autres' });
  const g = room.gameInstance; g.clearAllTimers(); g._startPlaying();
  const me = g.holderId; const syll = g.syllable; g.turnStartedAt -= 2000;
  g.handleAction(me, 'submitWord', { word: 'x' }); assert.equal(g.holderId, me);
  g.handleAction(me, 'said'); assert.notEqual(g.holderId, me);
  g.handleAction(me, 'refuse');
  const others = ids.filter((x) => x !== me);
  g.handleAction(others[0], 'refuse'); g.handleAction(others[0], 'refuse'); assert.notEqual(g.holderId, me);
  g.handleAction(others[1], 'refuse');
  assert.deepEqual([g.holderId, g.syllable], [me, syll]);
  g.cleanup();
});

test('Blind Test à voix haute : la solution, puis le verdict des autres', () => {
  const { room, ids } = makeRoom(3);
  room.together = true;
  const g = new BlindTestGame(room, { playMode: 'local', oral: true, miss: 'fin', malus: 50 }); room.gameInstance = g;
  assert.equal(g.options.answerMode, 'buzzer');
  g._reset(); ids.forEach((id) => g._addPlayer(id));
  const entry = { id: 'x', universe: 'film', answer: 'Titanic', alt: [], artist: 'James Horner', song: 'Rose', pop: 1 };
  g.rounds = [{ entry, preview: 'u', trackId: 1 }, { entry, preview: 'u', trackId: 1 }]; g._ask(0);
  g.handleAction(ids[1], 'buzz');
  assert.ok(!JSON.stringify(g.getPublicState()).includes('Titanic'));
  g.handleAction(ids[2], 'judge', { ok: true }); assert.equal(g.phase, 'ROUND');
  g.handleAction(ids[1], 'said'); assert.equal(g.getPublicState().buzz.card.answer, 'Titanic');
  g.handleAction(ids[1], 'judge', { ok: true }); assert.equal(g.phase, 'ROUND');
  g.handleAction(ids[2], 'judge', { ok: true });
  assert.deepEqual([g.phase, g.scores.get(ids[1])], ['REVEAL', 200]);
  g._ask(1); g.handleAction(ids[1], 'buzz'); g.handleAction(ids[1], 'said'); g.handleAction(ids[0], 'judge', { ok: false });
  assert.deepEqual([g.phase, g.scores.get(ids[1])], ['REVEAL', 150]);
  g.cleanup();
});

test('Mimes : la carte est cachée aux coéquipiers et à la télé, les adversaires valident, chacun joue à chaque manche', () => {
  const { room, ids, sent } = makeRoom(7);
  room.addScreen('tele'); room.startGame(MimesGame, { teams: 2 });
  const g = room.gameInstance;
  g.handleAction(ids[0], 'begin');
  let guard = 0; const actors = g.options.modes.map(() => new Set()); let found = 0;
  while (g.phase !== 'GAME_OVER') {
    assert.ok(guard++ < 500);
    if (g.phase === 'ROUND_END') { g.handleAction(ids[3], 'next'); continue; } // n'importe qui, pas seulement l'hôte
    const a = g.actorId; actors[g.roundIdx].add(a);
    const mate = ids.find((x) => x !== a && g.team.get(x) === g.team.get(a)); const foe = ids.find((x) => g.team.get(x) !== g.team.get(a));
    g.handleAction(mate, 'go'); assert.equal(g.phase, 'READY');
    g.handleAction(a, 'go');
    assert.equal(lastScreen(sent).private.card, undefined);
    for (const id of ids) assert.equal(!!g.getPrivateStateFor(id).card, id === a || g.team.get(id) !== g.team.get(a));
    const no = g.cardNo;
    g.handleAction(mate, 'found', { no }); assert.equal(g.list.length, 0, 'un coéquipier ne valide pas');
    g.handleAction(foe, 'found', { no }); g.handleAction(a, 'found', { no }); // double appui : une seule carte
    assert.equal(g.list.length, 1); found += 1;
    g.handleAction(foe, 'fault', { no: g.cardNo }); assert.equal(g.list[1].fault, true);
    g._endTurn();
  }
  assert.ok(actors.every((s) => s.size === 7), 'tout le monde a joué à chaque manche');
  assert.equal(g.totals().reduce((x, y) => x + y, 0), found);
  // correction après coup
  const l = g.lastTurn; const before = g.totals()[l.team]; g.handleAction(ids[1], 'fix', { i: 0 }); assert.equal(g.totals()[l.team], before - 1);
});

test("Mimes : départ de celui qui fait deviner, puis d'une équipe entière", () => {
  const { room, ids } = makeRoom(4);
  room.startGame(MimesGame, {}); const g = room.gameInstance; g.handleAction(ids[0], 'begin');
  g.handleAction(g.actorId, 'go'); const gone = g.actorId; const t = g.team.get(gone);
  room.players.delete(gone); g.onPlayerLeft(gone); assert.equal(g.phase, 'READY');
  const last = ids.find((x) => g.team.get(x) === t); room.players.delete(last); g.onPlayerLeft(last);
  assert.equal(g.phase, 'GAME_OVER');
});

test('Réunis : tout le monde fait avancer la partie, un double appui ne saute pas une étape', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
  const { room, ids } = makeRoom(4);
  assert.equal(room.canLead(ids[2]), false);
  room.setTogether(true); assert.equal(room.canLead(ids[2]), true); assert.equal(room.canLead('inconnu'), false);
  room.startGame(GAMES.quidenous, { mode: 'qui' }); const g = room.gameInstance;
  for (const id of ids) room.act(id, 'vote', { v: ids[0] });
  assert.equal(g.phase, 'RESULT');
  t.mock.timers.tick(2000);
  room.act(ids[2], 'next'); assert.equal(g.phase, 'VOTE');
  room.act(ids[3], 'next'); assert.equal(g.phase, 'VOTE', 'deux personnes appuient en même temps');
  t.mock.timers.tick(1000); room.act(ids[3], 'next'); assert.equal(g.phase, 'RESULT');
  g.cleanup();
  assert.equal(room.graceMs(120_000), 45 * 60_000); room.setTogether(false); assert.equal(room.graceMs(120_000), 120_000);
});

test('Joueurs sans téléphone : on leur prête un téléphone, et seulement dans les jeux prévus pour', () => {
  const { room, ids } = makeRoom(3); room.setTogether(true);
  const adam = room.addGuest('Adam'); assert.ok(adam);
  assert.deepEqual([room.players.size, room.toPublicState().players.length, room.toPublicState().guests.length], [3, 3, 1]);
  room.startGame(GAMES.quiz, {}); assert.equal(room.players.has(adam.id), false); room.gameInstance.cleanup(); room.endGame({});
  room.startGame(MimesGame, {}); const g = room.gameInstance; assert.equal(room.players.has(adam.id), true);
  g.handleAction(ids[0], 'begin'); g.actorId = adam.id; g.turnTeam = g.team.get(adam.id);
  assert.deepEqual(g.starters().sort(), [...ids].sort());
  const lender = ids.find((x) => g.team.get(x) !== g.turnTeam);
  room.act(lender, 'go'); assert.equal(g.screenId, lender); assert.ok(g.getPrivateStateFor(lender).card);
  // il arrive avec son téléphone : il reprend sa place dans son équipe
  const back = room.claimGuest(' adam ', 'sockAdam'); assert.equal(back.id, adam.id); assert.equal(back.guest, false); assert.equal(room.guests.size, 0);
  assert.equal(g._noPhone(adam.id), false); g.cleanup(); room.endGame({}); assert.equal(room.players.has(adam.id), true);
  // il ne reste que des joueurs sans téléphone : la salle est vide
  room.addGuest('Zoé'); room.startGame(MimesGame, {}); room.gameInstance.cleanup(); for (const id of [...ids, adam.id]) room.removePlayer(id); assert.equal(room.players.size, 0); assert.equal(room.hostId, null);
});

test('Sur le front : chacun son tour, correction, écran sans le mot', () => {
  const { room, ids, sent } = makeRoom(3);
  room.addScreen('tele'); room.startGame(FrontGame, { laps: 1 }); const g = room.gameInstance;
  for (let k = 0; k < 3; k++) {
    const h = g.holderId; g.handleAction(h, 'go');
    assert.equal(lastScreen(sent).private.card, undefined);
    g.handleAction(h, 'mark', { ok: true, no: g.cardNo }); assert.equal(g.list.length, 0); // pas encore sur le front
    g.startsAt = 0; const no = g.cardNo;
    g.handleAction(h, 'mark', { ok: true, no }); g.handleAction(ids[0], 'mark', { ok: true, no });
    assert.equal(g.scores.get(h), 1);
    g._endTurn(); g.handleAction(ids.find((x) => x !== h), 'fix', { i: 0 }); assert.equal(g.scores.get(h), 0);
    g.handleAction(h, 'next');
  }
  assert.equal(g.phase, 'GAME_OVER');
});

test('inclinaison : sol = trouvé, plafond = passé, une seule fois par geste', () => {
  const t = createTilt();
  const seq = [facing(10, 0), facing(90, 0), facing(150, 0), facing(170, 0), facing(95, 0), facing(20, 0), facing(0, 90), facing(0, 170)].map(t);
  assert.deepEqual(seq, [null, null, 'down', null, null, 'up', null, 'down']);
});

test('Action ou vérité : personne oublié, textes complets, fin de partie', () => {
  const { room, ids } = makeRoom(5);
  room.startGame(VeriteGame, { turns: 20, level: 'gene' }); const g = room.gameInstance;
  let guard = 0;
  while (g.phase !== 'GAME_OVER') {
    assert.ok(guard++ < 100); g.clearAllTimers(); g.setPhase('CHOOSE');
    g.handleAction(g.playerId, 'choose', { kind: 'hasard' });
    assert.ok(g.prompt && !g.prompt.includes('{x}'));
    const first = g.prompt; g.handleAction(g.playerId, 'another'); const second = g.prompt; assert.notEqual(first, second);
    g.handleAction(g.playerId, 'another'); assert.equal(g.prompt, second);
    g.handleAction(g.playerId, 'done', { ok: guard % 4 > 0 });
  }
  const played = g.ranking().map((r) => r.verite + r.action + r.refus);
  assert.equal(played.reduce((a, b) => a + b, 0), 20); assert.ok(Math.min(...played) >= 2, played.join());
  assert.ok(ids.length); g.cleanup();
});

test('contenus : assez de cartes, pas de doublon', () => {
  const all = CATEGORIES.flatMap((c) => c.words); const k = all.map((w) => w.toLowerCase());
  assert.deepEqual(k.filter((w, i) => k.indexOf(w) !== i), []);
  assert.ok(all.length >= 400);
  for (const l of Object.values(PROMPTS)) for (const list of Object.values(l)) { assert.ok(list.length >= 25); assert.equal(new Set(list).size, list.length); }
});

test('Action ou vérité : chacun passe autant de fois, le maître du jeu valide, chrono de la carte, gages qui durent', () => {
  const { room, ids } = makeRoom(9); const gm = ids[0]; room.together = true; room.setWatching(gm, true);
  room.startGame(VeriteGame, { turns: 20, level: 'famille', spin: false }); const g = room.gameInstance; assert.equal(g.total(), 24, '20 tours à 8 : trois fois chacun');
  const go = (kind) => { g.clearAllTimers(); g.setPhase('CHOOSE'); room.act(gm, 'choose', { kind }); assert.equal(g.phase, 'PROMPT', 'le maître du jeu peut choisir'); };
  go('action'); g.prompt = 'Tiens sur un pied pendant trente secondes, jusqu\'à ton prochain tour.'; g.sec = 30; const first = g.playerId; const other = ids.slice(1).find((x) => x !== first);
  g.handleAction(other, 'timer'); assert.equal(g.timerEnds, 0); room.act(gm, 'timer'); assert.ok(g.timerEnds > Date.now() + 28_000);
  room.act(gm, 'done', { ok: true }); assert.equal(g.scoreOf?.(first) ?? 0, g.scoreOf(first)); assert.equal(g.stats.get(first).score, 2); assert.equal(g.running.length, 1);
  const { n } = g.running[0]; g.handleAction(first, 'forgot', { n }); assert.equal(g.running.length, 1, 'pas lui-même'); g.handleAction(other, 'forgot', { n }); g.handleAction(other, 'forgot', { n });
  assert.deepEqual([g.running.length, g.stats.get(first).score], [0, 1], 'oublié : un point en moins, une seule fois');
  g.running.push({ n: 99, id: g.playerId, text: 'x', until: 'partie', turn: g.turn });
  while (g.phase !== 'GAME_OVER') { go(g.turn % 2 ? 'verite' : 'action'); assert.ok(!g.prompt.includes('{x}')); const who = g.playerId; room.act(gm, 'done', { ok: true }); assert.ok(!g.running.some((r) => r.until === 'moi' && r.id === g.playerId), who); }
  assert.deepEqual([...new Set(g.ranking().map((r) => r.verite + r.action + r.refus))], [3]); g.cleanup();
  for (const [t, s] of [['pendant vingt secondes, avec émotion', 20], ['Vous avez une minute pour l\'inventer', 60], ['Raconte ta journée', 0], ['Tiens-la quinze secondes.', 15]]) assert.equal(secondsIn(t), s);
});

test('Action ou vérité : le public applaudit, un point de plus à la moitié des autres, jamais pour soi', () => {
  const { room, ids } = makeRoom(6); const gm = ids[0]; room.together = true; room.setWatching(gm, true);
  room.startGame(VeriteGame, { turns: 10, level: 'amis' }); const g = room.gameInstance; g.clearAllTimers(); g.setPhase('CHOOSE'); g.handleAction(g.playerId, 'choose', { kind: 'verite' });
  const who = g.playerId; const others = ids.slice(1).filter((x) => x !== who); assert.equal(g.cheersNeeded(), 2);
  g.handleAction(who, 'cheer'); room.act(gm, 'cheer'); assert.equal(g.cheers.size, 0); g.handleAction(others[0], 'cheer'); g.handleAction(others[1], 'cheer'); g.handleAction(others[1], 'cheer'); assert.equal(g.cheers.size, 1);
  g.handleAction(others[2], 'cheer'); g.handleAction(who, 'done', { ok: true }); assert.deepEqual([g.stats.get(who).score, g.getPublicState().last], [2, { id: who, ok: true, pts: 2, bravo: true }]); assert.equal(g.cheers.size, 0);
  g.clearAllTimers(); g.setPhase('CHOOSE'); g.handleAction(g.playerId, 'choose', { kind: 'action' }); const b = g.playerId; for (const x of ids.slice(1)) g.handleAction(x, 'cheer'); g.handleAction(b, 'done', { ok: false }); assert.equal(g.stats.get(b).score, b === who ? 2 : 0, 'refusé : les applaudissements ne comptent pas'); g.cleanup();
});
