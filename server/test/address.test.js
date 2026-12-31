import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedOrigins, http, liveAddress } from '../src/utils/address.js';
import { moveUrl, pack, unpack } from '../../client/src/lib/address.js';

const box = (o = {}) => { const m = new Map(Object.entries(o)); return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), all: () => Object.fromEntries(m) }; };
const loc = { pathname: '/room/ABC123', search: '?x=1' };

test('Adresses autorisées : l\'ancienne et la nouvelle', () => {
  assert.deepEqual(allowedOrigins('https://a.onrender.com/, http://localhost:5173'), ['https://a.onrender.com', 'http://localhost:5173', 'https://onjoue.click', 'https://www.onjoue.click']);
  assert.equal(allowedOrigins('*'), '*'); assert.ok(allowedOrigins('').includes('https://onjoue.click'));
});

test('Nouvelle adresse : annoncée seulement quand elle affiche le jeu', async () => {
  let calls = 0; let reply = () => { throw new Error('nom pas encore relié'); };
  http.fetch = async (u) => { calls += 1; assert.equal(u, 'https://onjoue.click/adresse.json'); return reply(); };
  const t = 1e12;
  assert.equal(await liveAddress(t), null); assert.equal(await liveAddress(t + 1000), null); assert.equal(calls, 1);
  reply = () => ({ ok: true, json: async () => { throw new Error('page de parking'); } });
  assert.equal(await liveAddress(t + 61_000), null);
  reply = () => ({ ok: true, json: async () => ({ app: 'party-games' }) });
  const both = await Promise.all([liveAddress(t + 200_000), liveAddress(t + 200_000)]);
  assert.deepEqual(both, ['https://onjoue.click', 'https://onjoue.click']); assert.equal(calls, 3);
  reply = () => ({ ok: false }); // le nom n'est plus payé : l'ancienne adresse reprend
  assert.equal(await liveAddress(t + 900_000), null);
});

test('Déménagement : pseudo, avatar, XP et réglages suivent, pas le mot de passe admin ni la room', () => {
  const photo = `data:image/jpeg;base64,${'A'.repeat(60_000)}`;
  const from = box({ pseudo: 'Moh é😀', avatar: 'photo:local', avatarPhoto: photo, avatarChosen: '1', profileKey: 'abcdef-0123456789-abcd', 'reglages:mimes': '{"turnSec":60}', 'cartes:front': '{"text":"Le chat"}', soundMuted: '0', prophuntQuality: 'high', adminPassword: 'secret', roomCode: 'ABC123', playerId: 'x', avatarPhotoDraft: 'z', autreChose: 'non' });
  const url = moveUrl('https://onjoue.click', loc, from);
  assert.ok(url.startsWith('https://onjoue.click/room/ABC123?x=1#')); assert.ok(!url.includes('secret'));
  const to = box({ adresseVue: '1', profileKey: 'cle-neuve-jamais-utilisee' });
  assert.equal(unpack(new URL(url).hash, to), true);
  const { adresseVue, ...got } = to.all();
  assert.deepEqual(got, { pseudo: 'Moh é😀', avatar: 'photo:local', avatarPhoto: photo, avatarChosen: '1', profileKey: 'abcdef-0123456789-abcd', 'reglages:mimes': '{"turnSec":60}', 'cartes:front': '{"text":"Le chat"}', soundMuted: '0', prophuntQuality: 'high' });
});

test('Déménagement : arrivée sans affaires, déjà joueur ici, lien abîmé ou trafiqué', () => {
  const url = moveUrl('https://onjoue.click', loc, box());
  const empty = box(); assert.equal(unpack(new URL(url).hash, empty), true); assert.deepEqual(empty.all(), {});
  const mine = box({ pseudo: 'Lina', profileKey: 'k'.repeat(20) });
  assert.equal(unpack(new URL(moveUrl('https://onjoue.click', loc, box({ pseudo: 'Pirate' }))).hash, mine), true); assert.equal(mine.getItem('pseudo'), 'Lina');
  const broken = box(); assert.equal(unpack('#bagages=%%%', broken), true); assert.deepEqual(broken.all(), {});
  const evil = Buffer.from(JSON.stringify({ adminPassword: 'x', __proto__x: 'y', pseudo: 3 })).toString('base64url');
  const b = box(); unpack(`#bagages=${evil}`, b); assert.deepEqual(b.all(), {});
  assert.equal(unpack('#autre', box()), false);
  // trop lourd : la photo reste, l'XP part
  const heavy = pack(box({ avatarPhoto: 'A'.repeat(500_000), avatar: 'photo:local', profileKey: 'k'.repeat(20) })); assert.deepEqual(heavy, { profileKey: 'k'.repeat(20) });
});
