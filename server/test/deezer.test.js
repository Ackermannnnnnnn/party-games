import test from 'node:test';
import assert from 'node:assert/strict';
import { http, resolveEntry } from '../src/games/blindtest/deezer.js';

let n = 0;
const track = (artist, title, album) => ({ id: ++n, preview: 'x', title, title_short: title, artist: { name: artist }, album: { title: album } });
const find = async (entry, list) => {
  http.fetch = async () => ({ ok: true, json: async () => ({ data: list }) });
  return (await resolveEntry({ id: `t${++n}`, alt: [], universe: 'film', ...entry }))?.dzTitle ?? null;
};

test("un compositeur ne ramène pas la musique d'un autre film", async () => {
  const sw = { answer: 'Star Wars', artist: 'John Williams', song: 'Main Title' };
  assert.equal(await find(sw, [track('John Williams', 'Main Title (From "Home Alone")', "Maman, j'ai raté l'avion")]), null);
  assert.equal(await find(sw, [track('John Williams', 'Main Title', 'Home Alone'), track('John Williams', 'Main Title', 'Star Wars: A New Hope')]), 'Main Title');
  assert.equal(await find({ answer: 'Troie', artist: 'James Horner', song: 'Remember Me' }, [track('James Horner', 'Legends of the Fall', 'Legends')]), null);
});

test('titres en sigle et reprises karaoké', async () => {
  const m = (artist, song) => ({ universe: 'musique', answer: song, artist, song });
  assert.equal(await find(m('AC/DC', 'T.N.T.'), [track('AC/DC', 'T.N.T.', 'High Voltage')]), 'T.N.T.');
  assert.equal(await find(m('AC/DC', 'Thunderstruck'), [track('AC/DC', 'Thunderstruck (Karaoke)', 'x')]), null);
  assert.equal(await find(m('AC/DC', 'Thunderstruck'), [track('Autre', 'Thunderstruck', 'x')]), null);
});

test('réponses acceptées : sans la parenthèse, sigles, petites fautes', async () => {
  const { matches } = await import('../src/games/blindtest/BlindTestGame.js');
  const ok = (g, song) => matches(g, [song]);
  assert.ok(ok('satisfaction', "(I Can't Get No) Satisfaction"));
  assert.ok(ok('ymca', 'Y.M.C.A.'));
  assert.ok(ok('gimme gimme gimme', 'Gimme! Gimme! Gimme! (A Man After Midnight)'));
  assert.ok(ok('running up that hil', 'Running Up That Hill (A Deal With God)'));
  assert.ok(!ok('thriller', 'Y.M.C.A.'));
});
