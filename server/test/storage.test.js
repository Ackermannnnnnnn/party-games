import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeGitHub } from './helpers.js';

process.env.GITHUB_TOKEN = 'jeton-de-test';
const { http, commitFiles, readText, storageState } = await import('../src/utils/github.js');
const { ContentStore } = await import('../src/admin/stores.js');
const { profileStore, awardMatch, hashKey } = await import('../src/profiles/profiles.js');

const base = [{ id: 'a', category: 'geo', q: 'A' }, { id: 'b', category: 'geo', q: 'B' }];
const store = () => { const s = new ContentStore('t.json', 'category', 'all'); s.init(base); return s; };

test("les questions ajoutées dans l'admin survivent à un redémarrage", async () => {
  const gh = fakeGitHub(); http.fetch = gh.fetch;
  const s = store();
  const added = await s.add({ category: 'geo', q: 'C' });
  await s.update('a', { q: 'A2' });
  await s.delete('b');
  const again = store(); await again.load();
  assert.deepEqual(again.getAll().map((x) => x.q).sort(), ['A2', 'C']);
  assert.ok(again.getAll().some((x) => x.id === added.id));
});

test("rien n'est écrasé si la relecture échoue", async () => {
  const gh = fakeGitHub({ 'content/t.json': JSON.stringify({ upserts: { z: { id: 'z', q: 'Z' } }, deleted: [] }) });
  http.fetch = gh.fetch; gh.down = true;
  const s = store();
  await assert.rejects(s.add({ q: 'C' }));
  gh.down = false;
  await s.add({ category: 'geo', q: 'C' });
  assert.deepEqual(Object.values(JSON.parse(gh.files['content/t.json']).upserts).map((x) => x.q).sort(), ['C', 'Z']);
});

test('écritures simultanées et conflit : aucune ne se perd', async () => {
  const gh = fakeGitHub(); http.fetch = gh.fetch; gh.conflicts = 1;
  await Promise.all(['1', '2', '3'].map((n) => commitFiles([{ path: `f${n}`, content: n }], n, { branch: 'data' })));
  assert.deepEqual([gh.files.f1, gh.files.f2, gh.files.f3], ['1', '2', '3']);
});

test('profils : XP, statistiques par jeu, clé jamais écrite en clair', async () => {
  const gh = fakeGitHub(); http.fetch = gh.fetch;
  const key = 'cle-de-test-000000000000000000000001';
  const r = await awardMatch({ gameId: 'quiz', kind: 'score', players: 3, durationSec: 300, entries: [{ key, name: 'Moh', rank: 1, win: true }] });
  assert.equal(r[key].gained, 70);
  assert.deepEqual(await awardMatch({ gameId: 'quiz', kind: 'score', players: 3, durationSec: 3, entries: [{ key, name: 'Moh', rank: 1, win: true }] }), {});
  await profileStore.flush(); clearTimeout(profileStore.timer);
  const text = Object.entries(gh.files).find(([p]) => p.startsWith('profiles/'))[1];
  assert.ok(!text.includes(key));
  assert.deepEqual(JSON.parse(text)[hashKey(key)].byGame.quiz, { games: 1, wins: 1 });
});

test('jeton expiré : on lit encore, et le serveur le signale', async () => {
  const gh = fakeGitHub({ 'x.json': 'contenu' });
  http.fetch = async (url) => {
    if (url.startsWith('https://api.github.com')) return { status: 401, ok: false, headers: { get: () => null }, json: async () => ({}) };
    const f = gh.files[url.split('/data/')[1]];
    return { status: f ? 200 : 404, ok: !!f, text: async () => f };
  };
  assert.equal(await readText('x.json', 'data'), 'contenu');
  assert.equal(await readText('absent.json', 'data'), null);
  assert.equal(storageState(), 'refused');
  await assert.rejects(commitFiles([{ path: 'y', content: 'y' }], 'y', { branch: 'data' }), /Jeton GitHub refusé/);
});
