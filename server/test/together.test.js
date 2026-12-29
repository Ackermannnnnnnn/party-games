import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../src/games/registry.js';
import { historyStore } from '../src/history/history.js';
import { http as deezer } from '../src/games/blindtest/deezer.js';
import { BombPartyGame } from '../src/games/bombparty/BombPartyGame.js';
import { BlindTestGame } from '../src/games/blindtest/BlindTestGame.js';
import { MimesGame } from '../src/games/mimes/MimesGame.js';
import { FrontGame } from '../src/games/front/FrontGame.js';
import { VeriteGame } from '../src/games/verite/VeriteGame.js';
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
  room.together = true; room.startGame(BombPartyGame, {});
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
  const g = new BlindTestGame(room, { playMode: 'local', oral: true }); room.gameInstance = g;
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
  assert.deepEqual([g.phase, g.scores.get(ids[1])], ['REVEAL', 150]);
  g._ask(1); g.handleAction(ids[1], 'buzz'); g.handleAction(ids[1], 'said'); g.handleAction(ids[0], 'judge', { ok: false });
  assert.deepEqual([g.phase, g.scores.get(ids[1])], ['REVEAL', 100]);
  g.cleanup();
});

test('Mimes : la carte est cachée aux coéquipiers et à la télé, partie complète', () => {
  const { room, ids, sent } = makeRoom(7);
  room.addScreen('tele'); room.startGame(MimesGame, { teams: 2, cards: 20 });
  const g = room.gameInstance;
  g.handleAction(ids[0], 'begin');
  let guard = 0; const actors = new Set();
  while (g.phase !== 'GAME_OVER') {
    assert.ok(guard++ < 500);
    if (g.phase === 'ROUND_END') { g.handleAction(ids[0], 'next'); continue; }
    const a = g.actorId; actors.add(a);
    g.handleAction(a, 'go');
    const word = g.card.w;
    assert.ok(!JSON.stringify(lastScreen(sent)).includes(`"card":{"w":"${word}"`));
    for (const id of ids) assert.equal(!!g.getPrivateStateFor(id).card, id === a || g.team.get(id) !== g.team.get(a));
    const no = g.cardNo;
    g.handleAction(a, 'found', { no }); g.handleAction(a, 'found', { no }); // double appui : une seule carte
    assert.equal(g.won.length, 1);
    if (g.phase === 'TURN') g.handleAction(ids.find((x) => g.team.get(x) !== g.team.get(a)), 'fault', { no: g.cardNo });
    if (g.phase === 'TURN') g.handleAction(a, 'found', { no: g.cardNo });
    if (g.phase === 'TURN') g._endTurn();
  }
  assert.equal(g.totals().reduce((x, y) => x + y, 0), 60);
  assert.equal(actors.size, 7);
  assert.ok(g.winningTeams().length);
});

test("Mimes : départ de celui qui fait deviner, puis d'une équipe entière", () => {
  const { room, ids } = makeRoom(4);
  room.startGame(MimesGame, {}); const g = room.gameInstance; g.handleAction(ids[0], 'begin');
  g.handleAction(g.actorId, 'go'); const gone = g.actorId; const t = g.team.get(gone);
  room.players.delete(gone); g.onPlayerLeft(gone); assert.equal(g.phase, 'READY');
  const last = ids.find((x) => g.team.get(x) === t); room.players.delete(last); g.onPlayerLeft(last);
  assert.equal(g.phase, 'GAME_OVER');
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
