import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../src/games/registry.js';
import { FINAL_PHASES, GAME_LABELS, historyStore } from '../src/history/history.js';
import { http as deezer } from '../src/games/blindtest/deezer.js';
import { makeRoom } from './helpers.js';

historyStore.add = () => {};
deezer.fetch = async () => { throw new Error('pas de réseau pendant les tests'); };

for (const [id, Game] of Object.entries(GAMES)) {
  test(`${id} démarre, survit à un départ et à des actions absurdes`, async () => {
    const { room, ids, sent } = makeRoom(Math.max(6, Game.minPlayers));
    room.startGame(Game, {});
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(!sent.some((m) => m.data?.code === 'START_FAILED'));
    assert.ok(FINAL_PHASES[id] && GAME_LABELS[id]);
    const g = room.gameInstance;
    assert.ok(g, 'la partie est lancée');
    for (const p of [{}, null, { targetId: 'inconnu' }, { text: 'x'.repeat(5000) }]) {
      try { g.handleAction(ids[1], 'nimporte-quoi', p ?? {}); } catch (e) { assert.fail(e.stack); }
    }
    JSON.stringify([g.getPublicState(), ...ids.map((x) => g.getPrivateStateFor(x))]);
    room.removePlayer?.(ids[5]);
    JSON.stringify(g.getPublicState());
    g.cleanup();
  });
}
