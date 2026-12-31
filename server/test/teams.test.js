import test from 'node:test';
import assert from 'node:assert/strict';
import { historyStore } from '../src/history/history.js';
import { GAMES } from '../src/games/registry.js';
import { http } from '../src/games/blindtest/deezer.js';
import { choicesFor, deal, planFor, ruleFor, scoreBoard, sizesNow, sizesOf } from '../src/core/teams.js';
import { Player } from '../src/core/Player.js';
import { suggestComposition } from '../src/games/werewolf/roles.js';
import { EASY } from '../src/games/dessin/easy.js';
import { listCategories } from '../src/games/mimes/words.js';
import { makeRoom } from './helpers.js';

const saved = []; historyStore.add = (r) => saved.push(r);
http.fetch = async () => { throw new Error('hors ligne'); };
const open = (id, n, { together = true, plan, opts = {}, watch = [] } = {}) => {
  const r = makeRoom(n); r.room.together = together; if (plan !== undefined) r.room.teamPlans[id] = plan;
  for (const i of watch) r.room.setWatching(r.ids[i], true);
  r.room.openBriefing(GAMES[id], opts); return r;
};
const play = (id, n, o) => { const r = open(id, n, o); r.room.startGame(GAMES[id], o?.opts || {}); return { ...r, g: r.room.gameInstance }; };
const sizes = (g) => sizesNow(g.lineup.of, g.lineup.n).sort();

test('Équipes : tailles, choix possibles, tirage équilibré, score ramené à la même taille', () => {
  assert.deepEqual(sizesOf(7, 3), [3, 2, 2]);
  const solo = { solo: true, min: 2, max: 5, minSize: 2 };
  assert.deepEqual([2, 4, 5, 6, 9, 10].map((n) => choicesFor(solo, n)), [[0], [0, 2], [0, 2], [0, 2, 3], [0, 2, 3, 4], [0, 2, 3, 4, 5]]);
  assert.deepEqual([planFor(solo, 10, 5), planFor(solo, 6, 5), planFor(solo, 3, 2), planFor({ ...solo, solo: false }, 3, 2)], [5, 3, 0, null]);
  for (let n = 4; n <= 14; n++) for (const c of choicesFor(solo, n)) if (c) { const s = sizesNow(deal(Array.from({ length: n }, (_, i) => i), c), c); assert.ok(Math.max(...s) - Math.min(...s) <= 1); }
  assert.deepEqual(scoreBoard(new Map([['a', 0], ['b', 0], ['c', 1], ['d', 1], ['e', 1]]), 2, () => 10).map((x) => x.score), [30, 30]);
});

test('Préparation : on choisit le nombre d\'équipes, on déplace, on mélange, et la composition reste d\'un jeu à l\'autre', () => {
  const { room, ids } = open('quiz', 6); const st = () => room._briefingState().teams;
  assert.deepEqual([st().n, st().choices.map((c) => c.n)], [0, [0, 2, 3]]);
  room.brief(ids[1], 'plan', { n: 2 }); assert.equal(st().n, 2, 'réunis, tout le monde peut régler');
  room.together = false; room.brief(ids[1], 'plan', { n: 3 }); assert.equal(st().n, 2, 'à distance, seulement l\'hôte');
  room.brief(ids[0], 'plan', { n: 3 }); assert.deepEqual([st().n, st().ok], [3, true]);
  const of = st().of; const mate = ids.find((id) => id !== ids[1] && of[id] === of[ids[1]]);
  room.brief(ids[1], 'move', { t: (of[ids[1]] + 1) % 3 }); assert.equal(st().of[ids[1]], (of[ids[1]] + 1) % 3, 'chacun peut se déplacer');
  assert.equal(st().ok, false, 'un joueur est resté seul');
  room.brief(ids[1], 'move', { id: mate, t: 0 }); assert.equal(st().of[mate], of[mate], 'mais pas déplacer les autres');
  room.brief(ids[0], 'move', { id: mate, t: (of[mate] + 1) % 3 }); room.brief(ids[0], 'shuffle'); assert.equal(st().ok, true);
  room.brief(ids[0], 'ready'); assert.deepEqual(room._briefingState().ready, [ids[0]]);
  const kept = st().of; room.startGame(GAMES.quiz, {}); assert.equal(room.briefing, null);
  assert.deepEqual(Object.fromEntries(room.gameInstance.lineup.of), kept); assert.deepEqual(sizes(room.gameInstance), [2, 2, 2]);
  room.gameInstance.cleanup(); room.endGame({});
  room.teamPlans.bluff = 3; room.openBriefing(GAMES.bluff, {}); assert.deepEqual(room._briefingState().teams.of, kept);
  room.closeBriefing(); assert.equal(room.toPublicState().briefing, null);
  assert.equal(ruleFor(GAMES.imposter, {}), null); room.openBriefing(GAMES.imposter, {}); assert.equal(room._briefingState().teams, null);
});

test('Spectateurs : ils ne jouent pas, ne reçoivent aucun secret, et peuvent entrer ou sortir en cours de partie', () => {
  for (const id of Object.keys(GAMES)) {
    const n = Math.max(7, GAMES[id].minPlayers + 2);
    const { room, g, ids } = play(id, n, { watch: [0, 1], opts: id === 'werewolf' ? suggestComposition(n - 2) : {} });
    assert.ok(g, id); const [gm, w] = ids;
    assert.equal(g.playerIds.length, n - 2, id); assert.ok(!g.playerIds.includes(gm));
    room.emitGameState();
    const p = room._private(w); assert.ok(p.spectator && p.watching && !p.gm && !p.gmInfo, id);
    assert.ok(room._private(gm).gm, id);
    for (const type of ['answer', 'vote', 'castVote', 'guess', 'lie', 'bid', 'submitAnswer', 'submitWord', 'buzz']) room.act(w, type, { v: 'a', i: 0, idx: 0, value: 'x', targetId: ids[3] });
    // il se met à jouer, puis un joueur s'arrête
    room.setWatching(w, false); assert.ok(g.playerIds.includes(w), id); if (g.lineup) assert.notEqual(g.teamOf(w), null);
    room.setWatching(ids[3], true); assert.ok(!g.playerIds.includes(ids[3]), id);
    room.emitGameState(); g.cleanup();
  }
});

test('Le maître du jeu qui regarde fait avancer la partie et garde la main', () => {
  const { room, g, ids } = play('petitbac', 5, { watch: [0], opts: { validationMode: 'host' } });
  g._startWriting(); g._endWriting(); assert.equal(g.phase, 'VALIDATING');
  room.act(ids[0], 'hostJudge', { targetId: ids[1], category: g.activeCategories[0].id }); assert.equal(g.hostJudgments[ids[1]][g.activeCategories[0].id], true);
  g._phaseAt = 0; room.act(ids[0], 'forceScoring'); assert.equal(g.phase, 'SCORING'); g.cleanup();
  assert.equal(g.scores.has(ids[0]), false);
  const q = play('quiz', 4, { watch: [0], together: false }); q.g._ask(0); q.g._reveal();
  q.room.act(q.ids[0], 'next'); assert.equal(q.g.phase, 'QUESTION'); assert.ok(q.room._private(q.ids[0]).gmInfo[0].text);
  q.room.giveHost(q.ids[2]); assert.equal(q.room.hostId, q.ids[2]); assert.equal(q.room._private(q.ids[0]).gmInfo, undefined);
  q.g.cleanup();
});

test('Assez de joueurs ? Seuls ceux qui jouent comptent', () => {
  const { room, ids } = open('imposter', 4, { watch: [0] });
  assert.equal(room._briefingState().seated.length, 3); room.setWatching(ids[1], true); assert.equal(room._briefingState().seated.length, 2);
  room.setWatching(ids[1], false); room.addGuest('Mamie'); room.briefing = null; room.openBriefing(GAMES.quisuisje, {}); assert.equal(room._briefingState().seated.length, 4);
  room.removePlayer(ids[1]); assert.ok(!(ids[1] in room._briefingState().teams.of));
});

test('Points d\'équipe et historique : l\'équipe gagne, pas une personne', () => {
  const { room, g, ids } = play('quiz', 5, { plan: 2 });
  g._ask(0); const q = g.questions[0]; const small = [0, 1].find((t) => g.teamIds(t).length === 2);
  for (const id of ids) if (g.teamOf(id) === small) g.handleAction(id, 'answer', { idx: q.correct });
  g._reveal(); const pub = room._public(); assert.equal(pub.lineup.n, 2);
  const [a, b] = [small, 1 - small].map((t) => pub.lineup.board.find((x) => x.t === t).score); assert.ok(a > 0 && b === 0);
  g._end(); const rec = saved.at(-1); assert.match(rec.winner, /Équipe (rouge|bleue)/);
  assert.deepEqual(rec.standings.list.filter((x) => x.win).map((x) => x.id).sort(), g.teamIds(small).sort());
  g.cleanup();
});

test('BombParty, dés et Liar\'s Bar en équipes : les camps alternent, le dernier camp debout gagne', () => {
  for (const n of [4, 6, 10]) for (const plan of [2, 3]) {
    if (n < plan * 2) continue;
    const b = play('bombparty', n, { plan, opts: { lives: 1 } }).g; b._startPlaying();
    let guard = 0; const seen = new Set([b.holderId]);
    while (b.phase === 'PLAYING' && guard++ < 200) { const h = b.holderId; if (guard % 3) { b._giveBombTo(b._nextAlive(h)); } else b._explode(); if (b.holderId) { assert.ok(!b.sameTeam(h, b.holderId), 'la bombe change de camp'); seen.add(b.holderId); } }
    assert.equal(b.phase, 'GAME_OVER'); assert.ok(b.oneSideLeft(b._aliveIds())); assert.equal(b.getPublicState().ranking.length, n);
    assert.equal(b.teamBoard().filter((x) => x.score > 1000).length, 1); b.cleanup();

    const d = play('des', n, { plan, opts: { dice: 2 } }).g; guard = 0;
    while (d.phase !== 'GAME_OVER' && guard++ < 3000) { if (d.phase === 'REVEAL') { d._resume(d.nextFirst); continue; } const was = d.turnId; d._auto(); if (d.phase === 'BID') assert.ok(!d.sameTeam(was, d.turnId)); }
    assert.equal(d.phase, 'GAME_OVER'); assert.ok(d.oneSideLeft(d.alive())); d.cleanup();
  }
});

test('Liar\'s Bar à 10 et en duos : va au bout, personne ne vise son coéquipier', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
  for (const plan of [0, 2, 5]) {
    const { g } = play('liarsbar', 10, { plan, opts: { devilCard: true, bullets: 3, accuseMode: 'anyone', turnSec: 15 } });
    assert.equal(g.seats.length, 10); let guard = 0;
    while (g.phase !== 'GAME_OVER' && guard++ < 6000) {
      if (g.phase === 'TURN') {
        const id = g.currentId; if (g.lastPlay && g.lineup) assert.ok(!g.sameTeam(id, g.lastPlay.by));
        if (g.lineup && g.lastPlay) { const mate = g.seats.find((x) => x !== g.lastPlay.by && g.alive.has(x) && g.sameTeam(x, g.lastPlay.by)); if (mate) { g.handleAction(mate, 'liar'); assert.equal(g.phase, 'TURN', 'on n\'accuse pas son équipe'); } }
        if (g.lastPlay && (g._mustAccuse(id) || Math.random() < 0.4)) g.handleAction(id, 'liar'); else g.handleAction(id, 'play', { cardIds: g.hands.get(id).slice(0, 1).map((c) => c.id) });
      }
      t.mock.timers.tick(4_000);
    }
    assert.equal(g.phase, 'GAME_OVER', `plan ${plan}`); assert.equal(g.getPublicState().ranking.length, 10); g.cleanup();
  }
});

test('Dessin en équipes : la sienne d\'abord, les autres volent à la moitié du temps', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
  const { g, room } = play('dessin', 4, { plan: 2, together: false, opts: { drawSec: 60 } });
  const go = () => { g._choose(0); const mate = g.playerIds.find((id) => id !== g.drawerId && g.sameTeam(id, g.drawerId)); const foe = g.playerIds.find((id) => !g.sameTeam(id, g.drawerId)); return { mate, foe }; };
  let { mate, foe } = go(); const d1 = g.drawerId;
  g.handleAction(foe, 'guess', { text: g.word }); assert.equal(g.phase, 'DRAW', 'trop tôt pour voler');
  g.handleAction(mate, 'guess', { text: g.word }); assert.equal(g.phase, 'REVEAL'); assert.ok(g.scores.get(d1) > 0 && g.scores.get(mate) > 0);
  g._next(); assert.ok(!g.sameTeam(d1, g.drawerId), 'les équipes alternent');
  ({ mate, foe } = go()); const d2 = g.drawerId; const before = g.scores.get(d2);
  t.mock.timers.tick(30_100); g.handleAction(foe, 'guess', { text: g.word });
  assert.equal(g.phase, 'REVEAL'); assert.equal(g.scores.get(d2), before, 'volé : rien pour le dessinateur'); assert.ok(room._public().lineup.board.length === 2);
  g.cleanup();
});

test('Bluff, Cémantix, Blind Test, Mimes, Codenames, Qui est-ce et Prop Hunt suivent les équipes', () => {
  const b = play('bluff', 4, { plan: 2 }); const g = b.g; const [x, y] = [g.teamIds(0), g.teamIds(1)];
  g.handleAction(x[0], 'lie', { text: 'un piège bien ficelé' }); g._vote(); const i = g.choices.findIndex((c) => c.by.includes(x[0]));
  g.handleAction(x[1], 'vote', { i }); assert.equal(g.votes.size, 0, 'pas le bluff de son équipe'); assert.deepEqual(g.getPrivateStateFor(x[1]).mates, [i]);
  g.handleAction(y[0], 'vote', { i }); g._reveal(); assert.equal(g.scores.get(x[0]), 1); g.cleanup();

  const c = play('cemantix', 4, { plan: 2 }); const [p, q] = [c.g.teamIds(0), c.g.teamIds(1)]; const w = c.g.top[0].word;
  c.g.handleAction(p[0], 'guess', { word: w }); assert.equal(c.g.getPrivateStateFor(p[1]).guesses[0].word, w); assert.equal(c.g.getPrivateStateFor(q[0]).guesses.length, 0);
  c.g.phase === 'PLAYING' && c.g.handleAction(q[0], 'guess', { word: c.g.getMasterState().gmInfo[0].text });
  assert.deepEqual(q.map((id) => c.g.players.get(id).foundRank), [1, 1]); assert.equal(c.g.phase, 'PLAYING', 'l\'autre équipe continue'); c.g.handleAction(p[1], 'guess', { word: c.g.getMasterState().gmInfo[0].text });
  assert.equal(c.g.phase, 'REVEAL'); assert.equal(c.g.players.get(p[0]).foundRank, 2); c.g.cleanup();

  const m = play('mimes', 10, { plan: 5 }).g; assert.deepEqual([m.phase, m.teamsN], ['READY', 5]); for (const [id, t] of m.lineup.of) assert.equal(m.team.get(id), t); m.cleanup();
  const k = play('codenames', 6, { plan: 2 }).g; assert.ok(k._teamsReady()); for (const [id, t] of k.lineup.of) assert.equal(k.members.get(id).team, t ? 'blue' : 'red'); k.cleanup();
  const s = play('whoisit', 5, { opts: { mode: 'duel' } }).g; for (const [id, t] of s.lineup.of) assert.equal(s._sideOf(id), t ? 'B' : 'A'); s.cleanup();
  const h = play('prophunt', 6, { plan: 2 }).g; const hunters = [...h.roles].filter(([, r]) => r === 'hunter').map(([id]) => id); assert.equal(hunters.length, 3); assert.equal(new Set(hunters.map((id) => h.teamOf(id))).size, 1); assert.equal(h.totalRounds % 2, 0); h.cleanup();
});

test('Arrivée en cours de partie : dans l\'équipe la moins nombreuse', () => {
  const { room, g } = play('front', 5, { plan: 2 }); const small = [0, 1].find((t) => g.teamIds(t).length === 2);
  const p = new Player({ pseudo: 'Retard', socketId: 's9' }); room.addPlayer(p); assert.equal(g.teamOf(p.id), small); assert.equal(g.scores.get(p.id), 0); g.cleanup();
});

test('Liar\'s Bar : le poseur part alors que le suivant, sans cartes, devait le juger : la partie continue', () => {
  const { room, g, ids } = play('liarsbar', 4, { plan: 0 });
  const [a, b, c] = g.seats; const card = g.hands.get(a)[0];
  g.clearAllTimers(); g.phase = 'TURN'; g.currentId = b; g.hands.set(b, []); g.lastPlay = { by: a, cards: [card], at: Date.now() };
  assert.equal(g._mustAccuse(b), true);
  room.removePlayer(a); g.onPlayerLeft(a);
  assert.equal(g.phase, 'TURN'); assert.notEqual(g.currentId, b); assert.ok(g.hands.get(g.currentId).length);
  assert.ok(g.alive.has(c) && ids.length === 4);
  g.cleanup();
});

test('Maître du jeu qui anime : lui seul passe ou arrête, et un adversaire ne lance jamais le chrono d\'une autre équipe', () => {
  const { room, g, ids } = play('quisuisje', 5, { plan: 2, watch: [0] });
  assert.equal(room.canLead(ids[0]), true); assert.equal(room.canLead(ids[1]), false);
  assert.equal(g.phase, 'READY'); const foe = ids.slice(1).find((id) => !g.teams[g.turn].ids.includes(id));
  room.act(foe, 'go'); assert.equal(g.phase, 'READY');
  room.act(g.teams[g.turn].ids[0], 'go'); assert.equal(g.phase, 'PLAY');
  room.players.get(ids[0]).connected = false; assert.equal(room.canLead(ids[1]), true); // il a perdu sa connexion : la partie ne reste pas bloquée
  g.cleanup();
});

test('Imposteur avec Mr White : seul celui qui s\'en sort gagne, et le maître du jeu note les indices', () => {
  const { room, g, ids } = play('imposter', 6, { watch: [0], opts: { mrWhiteEnabled: true, clueMode: 'oral', clueRounds: 1 } });
  for (const id of g.speakingOrder) room.act(id, 'ready'); g._startSpeakingRound();
  const first = g.speakingOrder[0]; g._phaseAt = 0; room.act(ids[0], 'spoke', { text: ' Broche ' });
  assert.deepEqual(g.descriptions.get(first), ['Broche']);
  g._startVotePhase(); const imp = [...g.imposterIds][0]; const mw = g.mrWhiteId; const civ = g.speakingOrder.filter((id) => id !== imp && id !== mw);
  for (const id of g.speakingOrder) room.act(id, 'castVote', { targetId: id === imp ? civ[0] : imp, mrWhiteTargetId: civ[id === civ[0] ? 1 : id === civ[1] || id === imp ? 2 : 0] });
  const r = g.lastResult; assert.equal(r.winner, 'imposter');
  if (!g.eliminatedIds.has(mw)) { assert.equal(r.points[imp], 0); assert.ok(r.points[mw] > 0); }
  g.cleanup();
});

test('Quiz buzzer : le maître du jeu lit et juge, un buzz par équipe, faux passe la main, erreur d\'arbitrage corrigée', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
  const { room, g, ids } = play('quiz', 7, { plan: 3, opts: { buzzer: true, difficulty: 'medium', nbQuestions: 5, buzzMalus: 1 } });
  assert.ok(room.watchers.has(ids[0]), 'l\'hôte est mis maître du jeu'); assert.equal(g.master, ids[0]);
  t.mock.timers.tick(3600); assert.equal(g.phase, 'BUZZ');
  assert.equal(room._public().question, null); assert.ok(room._private(ids[0]).ask.question); assert.equal(room._private(ids[1]).ask, undefined);
  const [r, b, v] = [0, 1, 2].map((k) => ids.slice(1).filter((id) => g.teamOf(id) === k)); const J = (ok) => room.act(ids[0], 'judge', { ok, no: g.buzzNo });
  t.mock.timers.tick(60_000); assert.equal(g.phase, 'BUZZ'); // tant qu'il lit, pas de chrono
  room.act(ids[0], 'read'); t.mock.timers.tick(5000);
  room.act(r[0], 'buzz'); room.act(b[0], 'buzz'); assert.equal(g.buzz.by, r[0]);
  room.act(b[0], 'judge', { ok: true, no: g.buzzNo }); assert.equal(g.phase, 'ANSWER', 'un joueur ne juge pas quand il y a un maître du jeu');
  J(false); assert.equal(g.phase, 'BUZZ'); room.act(r[1], 'buzz'); assert.equal(g.phase, 'BUZZ', 'toute l\'équipe est hors jeu');
  room.act(b[1], 'buzz'); J(true); assert.equal(g.phase, 'REVEAL'); assert.equal(g.scores.get(b[1]), 2);
  assert.deepEqual(g.teamBoard().map((x) => x.score), [0, 2, 0]);
  room.act(ids[1], 'award', { side: 2 }); assert.equal(g.scores.get(b[1]), 2); // réservé au maître du jeu
  room.act(ids[0], 'award', { side: 2 }); assert.deepEqual(g.teamBoard().map((x) => x.score), [0, 0, 2]);
  t.mock.timers.tick(5000); room.act(ids[0], 'next'); room.act(ids[0], 'choices'); assert.equal(room._public().answers.length, 4); assert.equal(g.worth(), 1);
  room.act(ids[0], 'read'); t.mock.timers.tick(20_100); assert.equal(g.phase, 'REVEAL'); assert.equal(g.lastReveal.by, null);
  t.mock.timers.tick(5000); room.act(ids[0], 'next'); // plus de maître du jeu : la question s'affiche, les adversaires jugent
  room.setWatching(ids[0], false); assert.equal(g.master, null); assert.ok(room._public().question); assert.ok(g.phaseEndsAt);
  room.act(v[0], 'buzz'); assert.equal(g.canJudge(v[1]), false); assert.ok(room._private(r[0]).answer); room.act(r[0], 'judge', { ok: true, no: g.buzzNo }); assert.equal(g.phase, 'REVEAL');
  room.gameInstance.cleanup(); room.endGame({}); room.openBriefing(GAMES.quiz, { buzzer: true }); assert.ok(room.watchers.has(ids[0])); room.openBriefing(GAMES.bluff, {}); assert.ok(!room.watchers.has(ids[0]), 'il rejoue au jeu suivant');
});

test('Petit Bac : 10 s de plus par catégorie ajoutée, une catégorie à la fois, et le maître du jeu tranche', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
  const { room, g, ids } = play('petitbac', 5, { watch: [0], opts: { categoryIds: ['prenom', 'pays', 'animal', 'metier', 'fruit', 'objet', 'plat'], customCategories: [{ label: 'Boisson' }] } });
  assert.equal(g.roundMs(), 80_000); assert.equal(play('petitbac', 3, {}).g.roundMs(), 60_000);
  g.currentLetter = 'E'; t.mock.timers.tick(4100); assert.equal(g.phase, 'WRITING');
  const [a, b, c, d] = ids.slice(1); for (const [id, v] of [[a, 'Éléphant'], [b, 'elephant'], [c, 'Escargot'], [d, 'Erreur']]) room.act(id, 'submitAnswer', { category: 'animal', value: v });
  g._endWriting(); assert.equal(room._public().page, 0); assert.equal(room._public().masterId, ids[0]);
  room.act(a, 'page', { to: 1 }); assert.equal(g.page, 0); // seul le maître du jeu tourne la page
  room.act(ids[0], 'page', { to: 1 }); room.act(ids[0], 'page', { to: 1 }); assert.equal(g.page, 1);
  room.act(a, 'toggleChallenge', { targetId: d, category: 'animal' }); assert.deepEqual(g.challenges, {}); // il n'y a pas de vote quand il est là
  room.act(ids[0], 'hostJudge', { targetId: d, category: 'animal' }); room.act(ids[0], 'hostJudge', { targetId: a, category: 'animal' });
  assert.equal(g.hostJudgments[b].animal, true, 'même mot, même décision'); room.act(ids[0], 'hostJudge', { targetId: b, category: 'animal' });
  t.mock.timers.tick(5000); room.act(ids[0], 'forceScoring'); const r = g.lastRoundResult.result; assert.equal(g.phase, 'SCORING');
  assert.deepEqual([a, b, c, d].map((id) => r[id].perCategory.animal.points), [5, 5, 10, 0]);
  g.cleanup();
});

test('Loup-Garou mené par le maître du jeu : rien ne s\'enchaîne seul, il voit les choix, et l\'appli prend le relais s\'il décroche', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const opts = { wolves: 1, roles: ['sorciere', 'chasseur'], mayor: false, lead: 'maitre' };
  const { room, ids, g } = play('werewolf', 7, { opts });
  assert.ok(room.watchers.has(ids[0])); assert.equal(g.playerIds.length, 6); assert.ok(g.led);
  const seats = g.seats; g.assignments = new Map(seats.map((id, i) => [id, ['loup_garou', 'sorciere', 'chasseur'][i] || 'villageois']));
  const led = () => g.getMasterState().led; const next = () => { t.mock.timers.tick(1000); room.act(ids[0], 'skip'); };
  assert.match(led().info, /attend 6 joueurs/); for (const id of seats) room.act(id, 'ready');
  assert.equal(led().done, true); t.mock.timers.tick(600000); assert.equal(g.phase, 'DEAL', 'il décide quand la nuit tombe');
  room.act(seats[1], 'skip'); assert.equal(g.phase, 'DEAL', 'un joueur ne passe pas à sa place');
  next(); assert.equal(g.step, 'DUSK'); next(); assert.equal(g.step, 'WOLVES');
  room.act(seats[0], 'wolfVote', { targetId: seats[2] }); assert.equal(led().done, true); assert.ok(led().info.includes(room.players.get(seats[2]).pseudo));
  t.mock.timers.tick(600000); assert.equal(g.step, 'WOLVES'); next(); assert.equal(g.step, 'WITCH');
  assert.equal(led().done, false); room.act(seats[1], 'witch', { heal: false, killId: null }); next();
  assert.equal(g.phase, 'MORNING'); next(); assert.equal(g.phase, 'HUNTER'); room.act(seats[2], 'hunter', { targetId: seats[1] });
  assert.equal(g.phase, 'DEBATE'); for (const id of [seats[0], ...seats.slice(3)]) room.act(id, 'vote', { targetId: 'none' });
  assert.equal(led().done, true); assert.equal(g.getPublicState().allVotedAt, null); next(); assert.equal(g.phase, 'EXECUTION'); next();
  next(); assert.equal(g.step, 'WOLVES'); // son téléphone décroche : l'appli reprend l'étape, puis la lui rend
  room.players.get(ids[0]).connected = false; g.onHostChanged(); assert.ok(!g.led && g.stepEndsAt); t.mock.timers.tick(10000);
  room.players.get(ids[0]).connected = true; g.onHostChanged(); assert.ok(g.led && !g.stepEndsAt); t.mock.timers.tick(600000); assert.equal(g.step, 'WOLVES');
  room.act(seats[0], 'wolfVote', { targetId: seats[3] }); next(); assert.equal(g.phase, 'MORNING', 'la sorcière est morte, carte montrée : on ne l\'appelle plus');
});

test('Gartic Phone : les pages tournent par le maître du jeu, l\'auteur ou n\'importe qui, et le tableau du maître du jeu ne fuite pas', () => {
  const run = (opts, watch) => {
    const r = play('telephone', 5, { opts: { writeSec: 60, turns: 3, ...opts }, watch }); const { g, room } = r;
    while (g.phase !== 'ALBUM') { for (const id of g.order) g.handleAction(id, g.phase === 'DRAW' ? 'submitDrawing' : 'submitText', { step: g.step, text: `t${g.step}`, strokes: [{ c: '#000000', w: 5, p: [1, 1, 9, 9] }] }); if (g.phase !== 'ALBUM') assert.equal(room._private(g.order[0])?.desk, undefined); }
    const turn = (id) => { const n = g.shown; g.handleAction(id, 'albumNext'); return g.shown > n; }; return { ...r, turn, owner: g.chains[0].ownerId, other: g.order.find((id) => id !== g.chains[0].ownerId && id !== room.hostId) };
  };
  let x = run({ pages: 'maitre' }, [0]); assert.ok(!x.turn(x.owner) && !x.turn(x.other) && x.turn(x.ids[0]));
  x = run({ pages: 'maitre' }); assert.ok(!x.turn(x.other) && x.turn(x.ids[0]), 'même quand il joue');
  x = run({ pages: 'auteur' }, [0]); assert.ok(!x.turn(x.other) && x.turn(x.owner) && x.turn(x.ids[0])); assert.ok(x.g.getPrivateStateFor(x.owner).canTurn && !x.g.getPrivateStateFor(x.other).canTurn);
  x = run({ pages: 'tous' }, [0]); assert.ok(x.turn(x.other) && x.turn(x.owner)); x.g.clearAllTimers();
  const d = play('telephone', 5, { watch: [0] }); d.g.handleAction(d.g.order[0], 'submitText', { text: 'un chat' }); assert.equal(d.g.getMasterState().desk.find((l) => l.id === d.g.order[0]).text, 'un chat'); d.g.clearAllTimers();
});

test('BombParty réunis : on écrit et le dictionnaire vérifie, le maître du jeu peut accepter un mot ; à voix haute, lui seul refuse', () => {
  const { room, ids, g } = play('bombparty', 5, { watch: [0], opts: { check: 'ecrit' } }); g.clearAllTimers(); g._startPlaying(); g.clearAllTimers();
  assert.equal(g.options.oral, false); g.syllable = 'tra'; const a = g.holderId;
  room.act(a, 'said'); assert.equal(g.holderId, a, 'le mot doit être écrit'); room.act(a, 'submitWord', { word: 'trakalu' }); assert.equal(g.lastEvent.reason, 'UNKNOWN'); assert.equal(g.holderId, a);
  room.act(ids.find((id) => id !== a && id !== ids[0]), 'accept'); assert.equal(g.holderId, a, 'pas un joueur'); room.act(ids[0], 'accept'); assert.notEqual(g.holderId, a); assert.ok(g.used.has('trakalu'));
  g.syllable = 'tra'; const b = g.holderId; room.act(b, 'submitWord', { word: 'tracteur' }); assert.notEqual(g.holderId, b); g.clearAllTimers();
  const o = play('bombparty', 5, { watch: [0], opts: { check: 'maitre' } }); o.g.clearAllTimers(); o.g._startPlaying(); o.g.clearAllTimers(); assert.equal(o.g.options.oral, true);
  const c = o.g.holderId; o.g.turnStartedAt -= 5000; o.room.act(c, 'said'); assert.notEqual(o.g.holderId, c); o.room.act(o.g.holderId, 'refuse'); assert.notEqual(o.g.holderId, c); o.room.act(o.ids[0], 'refuse'); assert.equal(o.g.holderId, c); o.g.clearAllTimers();
});

test('Cémantix : mots offerts puis lettres, jamais le mot entier, et le maître du jeu peut aider', () => {
  const { room, ids, g } = play('cemantix', 4, { watch: [0], opts: { mode: 'equipe', hintMin: 2 } }); const secret = g.getMasterState().gmInfo[0].text;
  room.act(ids[1], 'hint'); assert.equal(g.hints.length, 0, 'un joueur ne s\'aide pas tout seul'); for (let k = 0; k < 8; k++) room.act(ids[0], 'hint');
  assert.equal(new Set(g.hints.map((h) => h.word)).size, 8); assert.ok(!g.hints.some((h) => h.word === secret)); assert.equal(g.getPublicState().mask, null);
  for (let k = 0; k < 40; k++) room.act(ids[0], 'hint'); const p = g.getPublicState(); assert.equal(p.mask.length, secret.length); assert.equal(p.mask.at(-1), '_'); assert.equal(p.hintLeft, false); assert.equal(p.nextHintAt, null); assert.ok(!('secret' in p));
  room.act(ids[1], 'guess', { word: secret }); assert.equal(g.phase, 'REVEAL'); g.clearAllTimers();
});

test('Codenames réunis : double temps au premier indice, chrono annoncé, indice écrit facultatif, refusé par le maître du jeu', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const { room, ids, g } = play('codenames', 9, { watch: [0], opts: { turnSec: 60, assassins: 2 } }); t.mock.timers.tick(1000); room.act(ids[0], 'startRound');
  assert.equal(g.board.filter((c) => c.color === 'assassin').length, 2); const spy = (x) => g._spyOf(x); const a = g.turn.team; const b = a === 'red' ? 'blue' : 'red';
  assert.equal(g.turn.endsAt - Date.now(), 120000); t.mock.timers.tick(120000); assert.equal(g.turn.team, b); assert.deepEqual(g.getPublicState().late, { team: a, stage: 'CLUE' });
  room.act(spy(b), 'giveClue', { count: 2, word: g.board[0].word }); assert.equal(g.turn.stage, 'CLUE', 'mot de la grille refusé'); room.act(spy(b), 'giveClue', { count: 2, word: 'zzyzx' });
  assert.deepEqual([g.turn.stage, g.turn.clue.word, g.getPublicState().late, g.turn.endsAt - Date.now()], ['GUESS', 'zzyzx', null, 60000]);
  room.act(ids[1], 'cancelClue'); assert.equal(g.turn.stage, 'GUESS'); room.act(ids[0], 'cancelClue'); assert.equal(g.turn.stage, 'CLUE'); assert.equal(g.history.length, 0);
  room.act(spy(b), 'giveClue', { count: 1 }); assert.equal(g.turn.clue.word, null); g.handleAction(g._agentsOf(b)[0], 'reveal', { index: g.board.findIndex((c) => c.color === b) }); room.act(ids[0], 'cancelClue'); assert.equal(g.turn.stage, 'GUESS', 'trop tard, une carte est retournée');
  room.act(ids[0], 'passTurn'); assert.equal(g.turn.team, a); g.clearAllTimers();
});

test('Blind Test réunis : raté, la musique repart pour les autres ; le maître du jeu juge, sinon le joueur se juge sans rien montrer', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const entry = { id: 'x', universe: 'film', answer: 'Titanic', alt: [], artist: 'James Horner', song: 'Rose', pop: 1 };
  const setup = (watch) => { const { room, ids, g } = play('blindtest', 5, { watch }); g._token += 1; g._reset(); g.playerIds.forEach((id) => g._addPlayer(id)); g.rounds = [0, 1].map(() => ({ entry, preview: 'u', trackId: 1 })); g._ask(0); return { room, ids, g }; };
  let { room, ids, g } = setup([0]); assert.equal(g.judge, ids[0]); t.mock.timers.tick(25000);
  room.act(ids[1], 'buzz'); room.act(ids[1], 'said'); assert.equal(g.buzz.card, null, 'le maître du jeu juge'); room.act(ids[1], 'judge', { ok: true }); assert.ok(g.buzz);
  room.act(ids[0], 'judge', { ok: false }); assert.deepEqual([g.phase, g.buzz, g.scores.get(ids[1])], ['ROUND', null, 0]); assert.ok(g.audio.playing && g.roundEndsAt - Date.now() >= 6000);
  room.act(ids[1], 'buzz'); assert.equal(g.buzz, null, 'un seul essai'); room.act(ids[2], 'buzz'); room.act(ids[0], 'judge', { ok: true }); assert.deepEqual([g.phase, g.scores.get(ids[2])], ['REVEAL', 130]); g.cleanup();
  ({ room, ids, g } = setup([])); assert.equal(g.judge, null); room.act(ids[1], 'buzz'); room.act(ids[2], 'said'); assert.equal(g.buzz.card, null); room.act(ids[1], 'said');
  assert.equal(g.getPrivateStateFor(ids[1]).solution.answer, 'Titanic'); assert.ok(!JSON.stringify([g.getPublicState(), g.getPrivateStateFor(ids[2])]).includes('Titanic'), 'les autres peuvent encore chercher');
  room.act(ids[2], 'judge', { ok: true }); assert.ok(g.buzz); room.act(ids[1], 'judge', { ok: false }); assert.equal(g.phase, 'ROUND'); for (const id of [ids[0], ids[2], ids[3], ids[4]]) { room.act(id, 'buzz'); room.act(id, 'said'); room.act(id, 'judge', { ok: false }); } assert.equal(g.phase, 'REVEAL', 'tout le monde a raté'); g.cleanup();
});

test('Liar\'s Bar, n\'importe qui accuse : trois secondes pour crier avant la pose suivante, jamais contre son équipe', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const { room, g } = play('liarsbar', 8, { plan: 2, opts: { accuseMode: 'anyone', turnSec: 30 } }); t.mock.timers.tick(3000);
  const a = g.currentId; const card = (id) => [g.hands.get(id)[0].id]; room.act(a, 'play', { cardIds: card(a) }); const b = g.currentId; assert.ok(!g.sameTeam(a, b));
  assert.equal(g.turnEndsAt - Date.now(), 33000); room.act(b, 'play', { cardIds: card(b) }); assert.equal(g.currentId, b, 'trop tôt');
  const mate = g.seats.find((x) => x !== a && g.sameTeam(x, a)); room.act(mate, 'liar'); assert.equal(g.phase, 'TURN'); t.mock.timers.tick(3000); room.act(b, 'play', { cardIds: card(b) }); assert.notEqual(g.currentId, b);
  const foe = g.seats.find((x) => x !== g.currentId && !g.sameTeam(x, b)); room.act(foe, 'liar'); assert.equal(g.phase, 'REVEAL'); assert.equal(g.reveal.accuser, foe); g.clearAllTimers();
  const n = play('liarsbar', 4, { opts: { accuseMode: 'next', turnSec: 30 } }); t.mock.timers.tick(3000); const c = n.g.currentId; n.room.act(c, 'play', { cardIds: [n.g.hands.get(c)[0].id] }); assert.equal(n.g.getPublicState().poseAt, 0); n.g.clearAllTimers();
});

test('Qui est-ce en équipes : chacun parle à son tour, on répond à voix haute, une erreur se corrige, 2 manches gagnantes', () => {
  const { room, g, ids } = play('whoisit', 9, { watch: [0], opts: { mode: 'duel', boardSize: 16 } }); const gm = ids[0];
  const first = g.turnId; const foe = g._other(first); const turn = () => { g.turnAt = 0; }; const S = () => g.getPublicState();
  assert.equal(g.options.oral, true); assert.deepEqual([S().sides.A.up, S().sides.B.up], [15, 15], 'son propre personnage est déjà abaissé');
  g.handleAction(g.sides.A.members[0], 'flip', { charId: g.sides.A.secret, down: false }); assert.equal(S().sides.A.up, 15);
  // la question se pose à voix haute : l'autre camp répond, pas le sien
  const asker = g._asker(first); const mates = g.sides[first].members; const [f] = g.sides[foe].members;
  turn(); g.handleAction(mates[1], 'answer', { answer: 'yes' }); assert.equal(g.turnId, first);
  g.handleAction(mates.find((x) => x !== asker), 'ask', { qid: 'male' }); assert.equal(g.turnId, first, 'un seul joueur parle');
  g.handleAction(f, 'answer', { answer: 'idk' }); assert.equal(g._asker(g.turnId), asker, 'personne ne sait : il garde son tour');
  g.handleAction(f, 'answer', { answer: 'yes' }); assert.equal(g._asker(g.turnId), asker, 'deux doigts en même temps ne comptent pas double');
  turn(); g.handleAction(f, 'answer', { answer: 'yes' }); assert.equal(g.turnId, foe);
  g.handleAction(asker, 'fix'); assert.equal(g.log.at(-1).answer, 'yes'); g.handleAction(f, 'fix'); assert.equal(g.log.at(-1).answer, 'no');
  g.handleAction(f, 'fix', { cancel: true }); assert.equal(g._asker(g.turnId), asker, 'réponse annulée : il reprend son tour');
  // le maître du jeu peut répondre ; un spectateur, non (voir plus haut)
  assert.equal(room._private(gm).canAnswer, true); turn(); room.act(gm, 'answer', { answer: 'no' }); assert.equal(g.turnId, foe);
  // chacun parle avant que le premier recommence
  const said = new Set([asker]); for (let i = 0; i < 6; i++) { if (g.turnId === first) said.add(g._asker(first)); turn(); room.act(gm, 'answer', { answer: 'no' }); }
  assert.equal(said.size, 4);
  // mauvais nom : tour perdu ; bon nom : manche ; deux manches : partie
  const wrong = g.board.find((c) => c !== g.sides.A.secret && c !== g.sides.B.secret); const t0 = g.turnId;
  g.handleAction(g._asker(t0), 'guess', { charId: wrong }); assert.equal(g.turnId, g._other(t0)); assert.equal(g.phase, 'PLAY');
  const starts = [g.first]; const win = (k) => { if (g.turnId !== k) { turn(); room.act(gm, 'answer', { answer: 'no' }); } g.handleAction(g._asker(k), 'guess', { charId: g.sides[g._other(k)].secret }); };
  win('A'); assert.equal(g.phase, 'RESULT'); g.handleAction(gm, 'next'); starts.push(g.first); assert.notEqual(starts[0], starts[1], 'l\'autre camp commence');
  win('B'); g.handleAction(gm, 'next'); assert.deepEqual(room.standings?.() ? [1, 1] : [g.sides.A.wins, g.sides.B.wins], [1, 1]);
  win('B'); assert.equal(g.phase, 'GAME_OVER'); assert.deepEqual(g.teamBoard().map((x) => x.score), [1, 2]);
  g.cleanup();
});

test('Qui est-ce : le temps passe le tour, les questions utiles, et un retardataire rejoint le camp le plus petit', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { room, g } = play('whoisit', 5, { together: false, opts: { mode: 'duel', turnSec: 30 } });
  const a = g.turnId; t.mock.timers.tick(30_400); assert.notEqual(g.turnId, a); assert.equal(g.log.at(-1).t, 'time');
  const id = g._asker(g.turnId); g.handleAction(id, 'ask', { text: 'Il sait voler ?' }); assert.equal(g.phase, 'WAIT_ANSWER'); t.mock.timers.tick(60_000); assert.equal(g.phase, 'WAIT_ANSWER', 'on attend la réponse');
  g.handleAction(g.sides[g._other(g.turnId)].members[0], 'answer', { answer: 'no' });
  const who = g._asker(g.turnId); const useful = g.getPrivateStateFor(who).useful; const up = g.board.filter((c) => !g.flips.get(g.turnId).has(c)).length;
  g.handleAction(who, 'ask', { qid: useful[0] }); assert.ok(g.getPublicState().sides[g._other(g.turnId)].up < up, 'une question utile élimine toujours quelqu\'un');
  const p = new Player({ id: 'tard', pseudo: 'Tard', socketId: 's' }); room.players.set('tard', p); g.enroll('tard'); g.onPlayerJoinedMidGame('tard');
  assert.deepEqual(['A', 'B'].map((k) => g.sides[k].members.length), [3, 3]); assert.ok(g.getPublicState().players.some((x) => x.id === 'tard')); g.cleanup();
});

test('Prop Hunt en équipes : 6 manches au plus, un point par demi-minute tenue, et le maître du jeu peut aider les chasseurs', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const { room, g, ids } = play('prophunt', 9, { plan: 2, watch: [0], opts: { hideSec: 30, huntSec: 180 } }); const gm = ids[0]; const events = []; const bc = room.broadcast.bind(room); room.broadcast = (e, d) => { if (e === 'game:event') events.push(d.type); return bc(e, d); };
  assert.equal(g.totalRounds, 6); assert.equal(room._private(gm).gm, true); assert.ok(!g.roles.has(gm));
  room.act(gm, 'masterRadar'); assert.equal(events.filter((x) => x === 'radar').length, 0, 'pas pendant la cachette');
  t.mock.timers.tick(30_100); assert.equal(g.phase, 'HUNT'); const [first, second, ...rest] = g._props(); const [h] = g._hunters(); const pts = (id) => g.scores.get(id);
  room.act(gm, 'masterRadar'); room.act(gm, 'masterRadar'); g.handleAction(h, 'masterRadar'); assert.equal(events.filter((x) => x === 'radar').length, 1, 'une fois, puis il attend');
  t.mock.timers.tick(31_000); assert.deepEqual([pts(first), pts(h)], [1, 0]);
  const find = (id) => { g.tf.get(h).p = [...g.tf.get(id).p]; g.hp.set(id, 1); g._hitPlayer(h, id, 50, null, 'smg', 80); }; find(first); t.mock.timers.tick(30_000);
  assert.deepEqual([pts(first), pts(second)], [1, 2], 'trouvé : les points s\'arrêtent');
  t.mock.timers.tick(125_000); assert.equal(g.phase, 'ROUND_END'); assert.equal(pts(second), 10, '6 demi-minutes et 4 points pour qui n\'est jamais trouvé'); assert.equal(rest.length, 2);
  assert.equal(g.result.fell[first].by, h); assert.ok(g.result.fell[first].sec >= 30); g.cleanup();
});

test('Sur le front en duos : le partenaire valide, les autres annulent un mot dit, et un tour décisif départage', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { room, g, ids } = play('front', 9, { plan: 4, watch: [0], opts: { turnSec: 60, passes: 1 } }); const gm = ids[0]; const pts = () => g.teamBoard().map((x) => x.score);
  const mateOf = (id) => g.teamIds(g.teamOf(id)).find((x) => x !== id); const foeOf = (id) => ids.slice(1).find((x) => !g.sameTeam(x, id));
  const go = () => { g.handleAction(g.holderId, 'go'); t.mock.timers.tick(3600); }; const mark = (id, ok = true, type = 'mark') => g.handleAction(id, type, { ok, no: g.cardNo });
  go(); const h = g.holderId; assert.deepEqual(g.getPublicState().givers, [mateOf(h)]);
  mark(foeOf(h)); assert.equal(g.list.length, 0, 'une autre équipe ne valide pas'); mark(mateOf(h)); room.act(gm, 'mark', { ok: true, no: g.cardNo }); assert.equal(g.scoreOf(h), 2);
  mark(h, true, 'fault'); mark(foeOf(h), false, 'fault'); assert.deepEqual([g.list.length, g.scoreOf(h), g.passesLeft()], [3, 2, 1], 'mot dit : ni point, ni « passer » en moins');
  t.mock.timers.tick(61_000); assert.equal(g.phase, 'RECAP'); room.act(gm, 'fix', { i: 2 }); assert.equal(g.scoreOf(h), 3, 'annulé à tort : le maître du jeu corrige');
  g.handleAction(gm, 'next'); let n = 1; const best = g.teamOf(h);
  while (g.queue.length || g.phase !== 'RECAP') { const x = g.holderId; go(); if (g.teamOf(x) === (best + 1) % 4 && n < 5) for (let i = 0; i < 3; i++) mark(x); t.mock.timers.tick(61_000); n += 1; if (g.queue.length) g.handleAction(gm, 'next'); }
  assert.equal(n, 8); assert.deepEqual(pts().sort(), [0, 0, 3, 3]); g.handleAction(gm, 'next');
  assert.equal(g.phase, 'READY'); assert.equal(g.getPublicState().tie, true); assert.equal(g.queue.length, 1); assert.equal(g.teamOf(g.holderId) === best || g.teamOf(g.holderId) === (best + 1) % 4, true);
  go(); assert.equal(g.turnMs, 30_000); mark(g.holderId); t.mock.timers.tick(31_000); g.handleAction(gm, 'next'); go(); t.mock.timers.tick(31_000); g.handleAction(gm, 'next');
  assert.equal(g.phase, 'GAME_OVER'); assert.equal(Math.max(...pts()), 4); g.cleanup();
});

test('Dessine, devine : mots faciles à dessiner, et un mot volé après la moitié du temps', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  assert.ok(EASY.length >= 350); assert.equal(new Set(EASY.map((c) => c.w)).size, EASY.length); const easy = new Set(EASY.map((c) => c.w)); const ok = new Set(listCategories().map((c) => c.id)); assert.ok(EASY.every((c) => ok.has(c.c)));
  const { room, g, ids } = play('dessin', 9, { plan: 2, watch: [0], opts: { drawSec: 60 } }); const gm = ids[0]; assert.equal(g.options.kind, 'simple');
  assert.ok(g.choices.every((c) => easy.has(c.w))); const d = g.drawerId; g.handleAction(d, 'choose', { i: 1 }); const foe = ids.slice(1).find((x) => !g.sameTeam(x, d)); const mate = ids.slice(1).find((x) => x !== d && g.sameTeam(x, d));
  room.act(gm, 'award', { id: foe }); assert.equal(g.phase, 'DRAW', 'trop tôt pour voler'); t.mock.timers.tick(31_000); room.act(gm, 'award', { id: foe });
  assert.equal(g.phase, 'REVEAL'); assert.equal(g.getPublicState().stolen, g.teamOf(foe)); assert.equal(g.scoreOf(d), 0); t.mock.timers.tick(8100);
  const d2 = g.drawerId; assert.ok(!g.sameTeam(d2, d)); g.handleAction(d2, 'choose', { i: 0 }); const before = g.scoreOf(d2); g.handleAction(d2, 'award', { id: ids.slice(1).find((x) => x !== d2 && g.sameTeam(x, d2)) }); assert.equal(g.getPublicState().stolen, null); assert.equal(g.scoreOf(d2) - before, 75); assert.ok(mate); g.cleanup();
  const many = GAMES.dessin.sanitize({ kind: 'tout' }); assert.equal(many.kind, 'tout');
  const r = play('dessin', 4, { opts: { kind: 'simple', categories: ['metiers'] } }); assert.ok(r.g._words().every((c) => c.c === 'metiers')); r.g.cleanup();
});
