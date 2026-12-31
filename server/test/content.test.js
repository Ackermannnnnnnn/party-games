import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORDS } from '../src/games/codenames/words.js';
import { CATALOG, UNIVERSES, pickCandidates } from '../src/games/blindtest/catalog.js';
import { ROLES } from '../src/games/werewolf/roles.js';
import { assetsDigest } from '../../tools/assets-digest.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();

test('Codenames : mots uniques', () => {
  assert.ok(WORDS.length >= 900);
  assert.equal(new Set(WORDS.map(norm)).size, WORDS.length);
});

test('Blind Test : catalogue complet, sans doublon', () => {
  assert.ok(CATALOG.length >= 1000, `${CATALOG.length} titres`);
  assert.equal(new Set(CATALOG.map((e) => e.id)).size, CATALOG.length);
  const keys = CATALOG.map((e) => `${e.universe}|${norm(e.artist)}|${norm(e.song)}|${norm(e.answer)}`);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
  for (const e of CATALOG) assert.ok(e.answer && e.artist && e.song && [1, 2].includes(e.pop) && Array.isArray(e.alt), JSON.stringify(e));
  for (const u of UNIVERSES) assert.ok(pickCandidates([u.id], 30).length >= 30, u.id);
});

test('Loup-Garou : mêmes cartes côté site et côté serveur', async () => {
  const client = await import('../../client/src/games/werewolf/roles.js');
  assert.deepEqual(Object.keys(client.ROLES).sort(), Object.keys(ROLES).sort());
  assert.deepEqual([...client.ROLE_ORDER].sort(), Object.keys(ROLES).sort());
});

test('Prop Hunt : code commun identique côté site et côté serveur', () => {
  const a = path.join(ROOT, 'client/src/games/prophunt/common'); const b = path.join(ROOT, 'server/src/games/prophunt/common');
  assert.deepEqual(fs.readdirSync(a), fs.readdirSync(b));
  for (const f of fs.readdirSync(a)) assert.equal(fs.readFileSync(path.join(a, f), 'utf8'), fs.readFileSync(path.join(b, f), 'utf8'), f);
});

test('Prop Hunt : fichiers 3D du CDN à jour (sinon : node tools/publish-assets.mjs --push)', async () => {
  const cdn = JSON.parse(fs.readFileSync(path.join(ROOT, 'client/src/games/prophunt/cdn.json'), 'utf8'));
  assert.equal(await assetsDigest(), cdn.digest);
});

test('appli installable : le manifeste et ses icônes existent', () => {
  const pub = path.join(ROOT, 'client/public');
  const m = JSON.parse(fs.readFileSync(path.join(pub, 'manifest.webmanifest'), 'utf8'));
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(pub, i.src)), i.src);
});

test('chaque jeu a sa fiche : règles complètes quels que soient les réglages, aide à chaque instant, durée, étiquettes', async () => {
  const { LIBRARY, FILTERS } = await import('../../client/src/games/library.js');
  const { GUIDES, guideOf } = await import('../../client/src/games/guides.js');
  const { NOW } = await import('../../client/src/games/now.js');
  const { SETTINGS, itemsOf } = await import('../../client/src/games/settings.js');
  const { GAMES } = await import('../src/games/registry.js');
  const { ruleFor } = await import('../src/core/teams.js');
  const ids = Object.keys(GAMES).sort();
  assert.deepEqual(Object.keys(LIBRARY).sort(), ids); assert.deepEqual(Object.keys(GUIDES).sort(), ids);
  assert.deepEqual([...Object.keys(NOW), 'prophunt'].sort(), ids); // Prop Hunt a ses propres consignes à l'écran
  const tags = new Set(FILTERS.map((f) => f.id));
  for (const [id, g] of Object.entries(LIBRARY)) {
    assert.ok(g.time && g.tags.length && g.tags.every((t) => tags.has(t)), id);
    assert.equal(g.tags.includes('duo'), GAMES[id].minPlayers <= 2, `${id} : à deux`);
    if (ruleFor(GAMES[id], {}, { n: 6 })) assert.ok(g.tags.includes('equipe'), `${id} : en équipes`);
    const variants = [{}, ...(SETTINGS[id]?.fields || []).flatMap((f) => itemsOf(f, { n: 6, together: true }).map(([v]) => ({ [f.k]: v })))];
    for (const options of variants) for (const together of [true, false]) for (const teams of [0, 2, 3]) {
      const x = guideOf(id, SETTINGS[id]?.defaults, { options, together, n: 6, teams }); const text = JSON.stringify(x);
      assert.ok(x.goal && x.win && x.steps.length >= 2 && x.steps.every(([t, d]) => t && d), `${id} ${JSON.stringify(options)}`);
      assert.ok(!/undefined|NaN|null|\[object/.test(text), `${id} ${JSON.stringify(options)} : ${text}`);
    }
  }
});
