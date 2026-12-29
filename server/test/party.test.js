import test from 'node:test';
import assert from 'node:assert/strict';
import { Party, partyPoints } from '../src/core/Party.js';
import { computeStandings } from '../src/core/standings.js';
import { makeRoom } from './helpers.js';

const who = (id) => ({ pseudo: id });

test('classements : ex æquo, camps, coopération', () => {
  assert.deepEqual(computeStandings('score', [{ id: 'a', score: 5 }, { id: 'b', score: 5 }, { id: 'c', score: 1 }]).map((x) => x.rank), [1, 1, 3]);
  assert.deepEqual(computeStandings('score', [{ id: 'a', score: 0 }]).map((x) => x.win), [false]);
  assert.deepEqual(computeStandings('camp', [{ id: 'a' }, { id: 'b' }], ['b']).map((x) => x.win), [false, true]);
  assert.equal(partyPoints('coop', {}), 3);
  assert.deepEqual([1, 2, 3, 4, 5, 9].map((rank) => partyPoints('score', { rank })), [10, 7, 5, 3, 1, 1]);
});

test('soirée : cumul, une seule partie comptée par étape, étape passée, podium', () => {
  const p = new Party(['quiz', 'codenames', 'blindtest']);
  const st = [{ id: 'A', rank: 1, win: true }, { id: 'B', rank: 2, win: false }];
  assert.equal(p.record('blindtest', 'score', st, who), false);
  assert.equal(p.record('quiz', 'score', st, who), true);
  assert.equal(p.record('quiz', 'score', st, who), false);
  p.next(); p.next();
  assert.deepEqual(p.steps.map((s) => s.status), ['done', 'skipped', 'todo']);
  p.record('blindtest', 'score', [{ id: 'b', rank: 1, win: true }, { id: 'A', rank: 2, win: false }], who);
  p.next();
  assert.equal(p.finished, true);
  assert.deepEqual(p.ranking().map((r) => [r.pseudo, r.points, r.rank]), [['A', 17, 1], ['b', 17, 1]]);
});

test('soirée dans une room : une vraie partie rapporte des points', async () => {
  const { room, ids } = makeRoom(4);
  const { CodenamesGame } = await import('../src/games/codenames/CodenamesGame.js');
  room.startParty(['codenames', 'quiz']);
  const g = new CodenamesGame(room, {});
  room.onMatchEnd(g, { durationSec: 60, standings: { kind: 'camp', list: ids.map((id, i) => ({ id, rank: i < 2 ? 1 : 2, win: i < 2 })), person: (id) => room.players.get(id) } });
  assert.deepEqual(room.party.ranking().map((r) => r.points), [8, 8, 2, 2]);
  room.nextPartyStep();
  assert.equal(room.selectedGameId, 'quiz');
  room.nextPartyStep();
  assert.equal(room.toPublicState().party.finished, true);
});
