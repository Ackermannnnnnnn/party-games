import test from 'node:test';
import assert from 'node:assert/strict';
import { historyStore } from '../src/history/history.js';
import { DessinGame } from '../src/games/dessin/DessinGame.js';
import { BluffGame, norm } from '../src/games/bluff/BluffGame.js';
import { FACTS } from '../src/games/bluff/facts.js';
import { QuiDeNousGame } from '../src/games/quidenous/QuiDeNousGame.js';
import { PREFERE, QUI } from '../src/games/quidenous/questions.js';
import { DesGame, countFace, minCount } from '../src/games/des/DesGame.js';
import { MimesGame } from '../src/games/mimes/MimesGame.js';
import { VeriteGame } from '../src/games/verite/VeriteGame.js';
import { customCards } from '../src/games/kit/TableGame.js';
import { makeRoom } from './helpers.js';

historyStore.add = () => {};
const setup = (Game, n, opts = {}) => { const r = makeRoom(n); r.room.startGame(Game, opts); return { ...r, g: r.room.gameInstance }; };

test('Bluff : contenus corrects', () => {
  assert.ok(FACTS.length >= 85);
  assert.equal(new Set(FACTS.map((f) => f.text)).size, FACTS.length);
  for (const f of FACTS) {
    assert.equal(f.text.split('___').length, 2, f.text);
    assert.equal(f.decoys.length, 3, f.text);
    const keys = [f.answer, ...f.decoys].map(norm);
    assert.equal(new Set(keys).size, 4, `${f.text} ${keys}`); assert.ok(keys.every(Boolean), f.text);
    for (const d of f.decoys) assert.ok(!f.also.some((a) => norm(a) === norm(d)), `${f.text} : ${d}`);
  }
});

test('Bluff : vérité refusée, bluffs identiques regroupés, points', () => {
  const { g, ids, sent } = setup(BluffGame, 4, { rounds: 5 });
  g.fact = { id: 'x', text: 'Un ___.', answer: 'le miel', decoys: ['la soupe', 'le thé', 'le savon'], also: ['du nectar'] };
  g.handleAction(ids[0], 'lie', { text: 'Du miel' }); g.handleAction(ids[0], 'lie', { text: 'nectar' });
  assert.equal(g.lies.size, 0); assert.equal(sent.filter((m) => m.data?.code === 'TRUTH').length, 2);
  g.handleAction(ids[0], 'lie', { text: 'Une brique' }); g.handleAction(ids[1], 'lie', { text: 'des briques' });
  g.handleAction(ids[2], 'lie', { text: 'la brique' });
  assert.ok(!JSON.stringify(g.getPublicState()).includes('brique'));
  g.handleAction(ids[3], 'lie', { text: 'un clou' });
  assert.equal(g.phase, 'VOTE');
  assert.ok(g.choices.length >= 4); assert.ok(!('truth' in g.getPublicState().choices[0]));
  const brique = g.choices.findIndex((c) => c.by.includes(ids[0])); const truth = g.choices.findIndex((c) => c.truth); const clou = g.choices.findIndex((c) => c.by.includes(ids[3]));
  assert.deepEqual(g.choices[brique].by, [ids[0], ids[2]]);
  g.handleAction(ids[0], 'vote', { i: brique }); assert.equal(g.votes.size, 0);
  g.handleAction(ids[0], 'vote', { i: truth }); g.handleAction(ids[1], 'vote', { i: brique }); g.handleAction(ids[2], 'vote', { i: clou }); g.handleAction(ids[3], 'vote', { i: brique });
  assert.equal(g.phase, 'REVEAL');
  assert.deepEqual(ids.map((id) => g.scores.get(id)), [4, 0, 2, 1]);
  for (let k = 0; g.phase !== 'GAME_OVER' && k < 50; k++) g.handleAction(ids[0], 'next');
  assert.equal(g.phase, 'GAME_OVER'); g.cleanup();
});

test('Bluff : un départ ne bloque pas la manche', () => {
  const { g, ids, room } = setup(BluffGame, 3);
  g.handleAction(ids[0], 'lie', { text: 'abc' }); g.handleAction(ids[1], 'lie', { text: 'def' });
  room.players.delete(ids[2]); g.onPlayerLeft(ids[2]);
  assert.equal(g.phase, 'VOTE'); g.cleanup();
});

test('Qui de nous : majorité, cartes perso, votes secrets', () => {
  const { g, ids } = setup(QuiDeNousGame, 4, { count: 10, custom: 'Qui de nous mange le plus ?\nMer | Montagne', customOnly: true });
  assert.equal(g.deck.length, 2);
  g.q = { t: 'qui', text: 'x ?' };
  g.handleAction(ids[0], 'vote', { v: 'inconnu' }); assert.equal(g.votes.size, 0);
  g.handleAction(ids[0], 'vote', { v: ids[1] }); assert.equal(g.getPublicState().result, null);
  g.handleAction(ids[1], 'vote', { v: ids[1] }); g.handleAction(ids[2], 'vote', { v: ids[0] }); g.handleAction(ids[3], 'vote', { v: ids[2] });
  assert.equal(g.phase, 'RESULT'); assert.deepEqual(g.result.top, [ids[1]]);
  assert.deepEqual(ids.map((id) => g.scores.get(id)), [1, 1, 0, 0]);
  g.handleAction(ids[0], 'next'); g.handleAction(ids[0], 'next'); g.handleAction(ids[0], 'next');
  assert.equal(g.phase, 'GAME_OVER'); assert.deepEqual(g.getPublicState().named, [{ id: ids[1], n: 1 }]);
  assert.ok(QUI.length >= 60 && PREFERE.length >= 45 && PREFERE.every((p) => p.length === 2 && p[0] && p[1]));
  assert.equal(new Set(QUI).size, QUI.length); g.cleanup();
});

test('Dés menteurs : surenchères avec et sans jokers', () => {
  const b = (count, face) => ({ count, face });
  assert.deepEqual([minCount(null, 4, true), minCount(b(3, 4), 5, true), minCount(b(3, 4), 4, true), minCount(b(3, 4), 3, true)], [1, 3, 4, 4]);
  assert.deepEqual([minCount(b(5, 4), 1, true), minCount(b(3, 1), 4, true), minCount(b(3, 1), 1, true), minCount(b(5, 4), 1, false)], [3, 7, 4, 6]);
  assert.equal(countFace([1, 1, 4, 4, 6], 4, true), 4); assert.equal(countFace([1, 1, 4], 1, true), 2); assert.equal(countFace([1, 1, 4], 4, false), 1);
});

test('Dés menteurs : menteur, pile, dés cachés', () => {
  const { g, ids } = setup(DesGame, 3); const [a, b, c] = g.order;
  const set = () => { g.dice.set(a, [1, 2, 2, 3, 4]); g.dice.set(b, [2, 5, 5, 6, 6]); g.dice.set(c, [1, 3, 3, 4, 6]); };
  set();
  assert.ok(!JSON.stringify(g.getPublicState()).includes('"shown":['));
  assert.deepEqual(g.getPrivateStateFor(b).dice, [2, 5, 5, 6, 6]);
  g.handleAction(a, 'bid', { count: 1, face: 1 }); assert.equal(g.bid, null); // pas de joker en ouverture
  g.handleAction(b, 'bid', { count: 3, face: 2 }); assert.equal(g.bid, null); // pas son tour
  g.handleAction(a, 'bid', { count: 5, face: 2 }); g.handleAction(b, 'bid', { count: 5, face: 2 }); assert.equal(g.turnId, b);
  g.handleAction(b, 'liar'); // 5 deux avec les jokers : l'annonce est vraie
  assert.deepEqual([g.result.real, g.result.loserId, g.count.get(b)], [5, b, 4]);
  g.handleAction(ids[0], 'next'); g.handleAction(b, 'next'); assert.equal(g.turnId, b); assert.equal(g.phase, 'BID');
  g.dice.set(a, [2, 2, 2, 2, 2]); g.dice.set(b, [3, 3, 3, 3]); g.dice.set(c, [4, 4, 4, 4, 4]);
  g.handleAction(b, 'bid', { count: 4, face: 3 }); g.count.set(c, 4); g.handleAction(c, 'exact');
  assert.deepEqual([g.result.loserId, g.result.gainId, g.count.get(c)], [null, c, 5]); g.cleanup();
});

test('Dés menteurs : 200 parties se terminent, avec départs', () => {
  for (let k = 0; k < 200; k++) {
    const { g, room } = setup(DesGame, 2 + (k % 7), { turnSec: 0, wild: k % 2 === 0 }); let guard = 0;
    while (g.phase !== 'GAME_OVER') {
      assert.ok(guard++ < 2000);
      if (g.phase === 'REVEAL') { g._resume(g.nextFirst); continue; }
      if (k % 5 === 0 && guard === 6 && g.alive().length > 2) { const x = g.alive()[1]; room.players.delete(x); g.onPlayerLeft(x); continue; }
      const r = Math.random();
      if (g.bid && r < 0.3) g.handleAction(g.turnId, 'liar'); else if (g.bid && r < 0.36) g.handleAction(g.turnId, 'exact'); else g._auto();
    }
    assert.equal(g.alive().length, 1); assert.equal(new Set(g.places()).size, g.order.length); g.cleanup();
  }
});

test('Dessine, devine : le mot reste caché, points, dessin trait par trait', () => {
  const { g, ids, sent } = setup(DessinGame, 3); const d = g.drawerId; const [x, y] = ids.filter((i) => i !== d);
  assert.equal(g.getPrivateStateFor(x).choices, null); assert.equal(g.getPrivateStateFor(d).choices.length, 3);
  g.handleAction(x, 'choose', { i: 1 }); assert.equal(g.phase, 'CHOOSE');
  g.choices[1] = { w: 'Tour Eiffel', icon: 'x' }; g.handleAction(d, 'choose', { i: 1 });
  assert.equal(g.getPublicState().mask.join(''), '____ ______'); assert.equal(g.getPrivateStateFor(x).word, null); assert.equal(g.getPrivateStateFor(d).word, 'Tour Eiffel');
  const op = { c: '#112233', w: 8, p: [1, 2, 30, 40] };
  g.handleAction(x, 'op', { key: g.key, op }); assert.equal(g.ops.length, 0);
  g.handleAction(d, 'op', { key: g.key, op }); g.handleAction(d, 'op', { key: g.key, op: { c: 'rouge', p: 'x' } }); assert.equal(g.ops.length, 1);
  assert.deepEqual(sent.filter((m) => m.data?.type === 'draw' && m.data.payload.op).length, 1);
  assert.ok(!JSON.stringify(g.getPublicState()).includes('"p":'));
  g.handleAction(d, 'guess', { text: 'tour eiffel' }); assert.equal(g.found.size, 0);
  g.handleAction(x, 'guess', { text: 'fusée' }); assert.equal(g.feed.length, 1);
  g.handleAction(x, 'guess', { text: 'la tour eifel' }); assert.ok(g.found.has(x)); assert.ok(!JSON.stringify(g.getPublicState()).includes('eifel'));
  assert.equal(g.getPrivateStateFor(y).word, null);
  g._hint(); g._hint(); g._hint(); g._hint(); g._hint(); assert.ok(g.revealed.size <= 3);
  g.handleAction(y, 'guess', { text: 'TOUR EIFFEL' }); assert.equal(g.phase, 'REVEAL');
  assert.equal(g.scores.get(d), 150); assert.ok(g.scores.get(x) >= g.scores.get(y));
  for (let k = 0; g.phase !== 'GAME_OVER' && k < 20; k++) { if (g.phase === 'CHOOSE') g._choose(0); else if (g.phase === 'DRAW') g._reveal(); else g._next(); }
  assert.equal(g.getPublicState().gallery.length, 1); g.cleanup();
});

test('Dessine, devine réunis : le dessinateur désigne le gagnant, la télé reçoit le dessin mais pas le mot', () => {
  const { room, ids, sent } = makeRoom(4); room.addScreen('tele'); room.startGame(DessinGame, {}); const g = room.gameInstance;
  const d = g.drawerId; g.choices[0] = { w: 'Girafe', icon: '' }; g.handleAction(d, 'choose', { i: 0 });
  g.handleAction(d, 'op', { key: g.key, op: { c: '#000000', w: 5, p: [1, 1, 9, 9] } });
  room.emitGameState();
  const tv = sent.filter((m) => m.target === 'tele' && m.event === 'game:state').at(-1).data;
  assert.equal(tv.private.ops.length, 1); assert.ok(!JSON.stringify(tv).includes('Girafe'));
  const x = ids.find((i) => i !== d); g.handleAction(x, 'guess', { text: 'girafe' }); assert.equal(g.found.size, 0);
  g.handleAction(x, 'award', { id: room.hostId === x ? d : x }); assert.equal(g.phase, 'DRAW');
  g.handleAction(d, 'award', { id: x }); assert.equal(g.phase, 'REVEAL'); assert.equal(g.scores.get(d), 75); g.cleanup();
});

test('cartes personnalisées : nettoyées, en priorité, et jamais dans l\'état public', () => {
  assert.deepEqual(customCards('  Un  \n\nun\n<b>Deux</b>\n'), ['Un', 'b Deux /b']);
  assert.equal(customCards(42).length, 0); assert.equal(customCards(Array.from({ length: 500 }, (_, i) => `c${i}`).join('\n')).length, 200);
  const own = Array.from({ length: 12 }, (_, i) => `Perso ${i}`).join('\n');
  const { g, ids } = setup(MimesGame, 4, { cards: 20, custom: own }); g.handleAction(ids[0], 'begin');
  assert.equal(g.decks.flat().filter((c) => c.c === 'perso').length, 12); assert.deepEqual(g.decks.map((d) => d.length), [20, 20, 20]);
  assert.ok(!JSON.stringify(g.getPublicState()).includes('Perso')); g.cleanup();
  const o = setup(MimesGame, 4, { custom: own, customOnly: true }); o.g.handleAction(o.ids[0], 'begin'); assert.deepEqual(o.g.decks.map((d) => d.length), [10, 10, 10]); assert.ok(o.g.decks.every((d) => new Set(d.map((c) => c.w)).size === 10)); o.g.cleanup();
  const v = setup(VeriteGame, 3, { custom: 'A: Saute\nV: Dis tout\nQuestion simple', customOnly: true });
  assert.deepEqual(v.g.mine, { verite: ['Dis tout', 'Question simple'], action: ['Saute'] });
  v.g.setPhase('CHOOSE'); v.g.handleAction(v.g.playerId, 'choose', { kind: 'action' }); assert.equal(v.g.prompt, 'Saute'); v.g.cleanup();
});
