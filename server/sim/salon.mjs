/**
 * Simulateur de soirées « tous dans la même pièce ».
 *
 * De faux joueurs jouent au vrai code du serveur, en temps accéléré. Ils se comportent comme des gens : ils
 * parlent au lieu d'appuyer, posent leur téléphone (qui se verrouille, puis perd la connexion), oublient de
 * valider, quittent la pièce avec l'hôte, arrivent en retard. On mesure ce que ça donne pour la soirée :
 *   jeu      part du temps où il se passe quelque chose (parler, chercher, mimer, voter, rire du résultat)
 *   attente  part du temps où l'on attend un appui sur un téléphone, ou un compte à rebours
 *   blocage  plus longue attente d'affilée (s)
 *   coupé    chronos ou départs qui coupent des gens en train de jouer
 *
 *   node sim/salon.mjs [jeu,jeu] [--reps 10] [--sizes 4,5,6] [--json fichier] [--v avant|apres]
 *   --hasard : réglages tirés au sort, et changés pendant la partie (toutes les parties doivent quand même finir)
 */
import { mock } from 'node:test';
import { writeFileSync } from 'node:fs';
import { drivers } from './joueurs.mjs';
import { SETTINGS, itemsOf } from '../../client/src/games/settings.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const VERSION = arg('v', 'apres');
const { historyStore } = await import('../src/history/history.js');
const { logger } = await import('../src/utils/logger.js');
const { GAMES } = await import('../src/games/registry.js');
const { Player } = await import('../src/core/Player.js');
const { Room } = await import('../src/core/Room.js');
const { http } = await import('../src/games/blindtest/deezer.js').catch(() => ({}));
historyStore.add = () => {};
for (const k of ['info', 'warn', 'error', 'debug']) if (logger[k]) logger[k] = () => {};
if (http) http.fetch = async (u) => { const q = decodeURIComponent(u); const m = /artist:"(.*?)" track:"(.*?)"/.exec(q); const t = { id: 1 + (q.length * 7919) % 1e6, preview: 'x.mp3', title: m?.[2] || 'x', title_short: m?.[2] || 'x', artist: { name: m?.[1] || 'x' }, album: { title: 'x', cover_medium: '' } }; return { ok: true, json: async () => (q.includes('/track/') ? t : { data: [t] }) }; };

const R = Math.random;
export const rnd = (a, b) => a + (b - a) * (R() + R()) / 2;
const S = 1000;
const LOCK_AFTER = 30 * S;       // mise en veille d'un téléphone qu'on ne touche pas
const DROP_AFTER = 45 * S;       // un téléphone verrouillé perd sa connexion
const CAP = 45 * 60 * S;
const HASARD = process.argv.includes('--hasard');
/** Des réglages au hasard parmi ceux proposés à l'hôte. */
const draw = (id, n, keep) => Object.fromEntries((SETTINGS[id]?.fields || []).filter(keep).map((f) => { const l = itemsOf(f, { n, together: true }); return [f.k, l[Math.floor(R() * l.length)][0]]; }).concat(id === 'quiz' && R() < 0.5 ? [['buzzer', true]] : []));
const NAMES = ['Moh', 'Lina', 'Yanis', 'Sofia', 'Adam', 'Inès', 'Karim', 'Nora', 'Sami', 'Léa'];

export const SCENARIOS = {
  normal: 'tout le monde joue',
  hote: "l'hôte quitte la pièce 4 minutes sans son téléphone",
  distrait: 'un joueur regarde ailleurs une fois sur trois',
  depart: 'un joueur rentre chez lui au bout de 3 minutes',
  retard: 'un joueur arrive au bout de 2 minutes',
};

async function party(gameId, n, scenario, opts) {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_800_000_000_000 });
  const io = { to: () => ({ emit: (ev, d) => { if (ev === 'game:event') events.push(d); } }), sockets: { adapter: { rooms: new Map() }, sockets: new Map() } };
  const events = [];
  const room = new Room('SALON1', io);
  const people = [];
  const join = (name) => { const p = new Player({ pseudo: name, socketId: `s${name}`, avatar: 'goku' }); room.addPlayer(p); return p.id; };
  for (let i = 0; i < n; i++) people.push({ name: NAMES[i], id: join(NAMES[i]), touch: Date.now(), locked: 0, dropped: false, gone: false, taps: 0, unlocks: 0, engaged: 0, away: null });
  room.setTogether(true);
  if (HASARD) { // l'hôte anime parfois sans jouer, et on joue parfois en équipes
    if (R() < 0.3 && n > GAMES[gameId].minPlayers) room.setWatching(people[0].id, true);
    room.openBriefing(GAMES[gameId], opts || {});
    const ch = room._briefingState().teams?.choices || [];
    if (ch.length) { room.teamPlans[gameId] = ch[Math.floor(R() * ch.length)].n; room._arrange({ fresh: true }); }
  }
  room.startGame(GAMES[gameId], opts || {});
  const g0 = room.gameInstance;
  if (!g0) return null;
  const t0 = Date.now();
  let nextTune = HASARD ? t0 + rnd(20, 90) * S : Infinity;
  const grace = VERSION === 'avant' ? 120 * S : room.graceMs(120 * S); // délai avant d'être retiré de la salle
  const handover = 20 * S;
  const st = { play: 0, wait: 0, stall: 0, worst: 0, cut: 0, taps: 0, busyTaps: 0, forced: 0, points: 0, rounds: 0, kicked: 0, done: false };
  const memo = {};               // mémoire du pilote (questions posées, difficulté des cartes…)
  const ready = new Map();
  const host = people[0]; const distracted = people[Math.min(2, n - 1)];
  if (scenario === 'hote') { const a = rnd(60, 150) * S; host.away = [t0 + a, t0 + a + 240 * S]; }
  let step = S;
  let left = false; let lateIn = false; let stall = 0;
  const byId = (id) => people.find((x) => x.id === id);
  const ctx = { room, memo, events, rnd, people, version: VERSION, now: () => Date.now(), cut: () => { st.cut += 1; } };
  const drive = drivers[gameId];

  while (Date.now() - t0 < CAP) {
    const g = room.gameInstance;
    if (!g) break;
    const now = Date.now();
    // ── le monde réel ──
    const wake = VERSION !== 'avant'; // l'application garde l'écran allumé pendant une partie
    for (const p of people) {
      if (p.gone) continue;
      const isAway = p.away && now >= p.away[0] && now < p.away[1];
      if (!p.locked && now - p.touch > LOCK_AFTER) { // 7 fois sur 10, on le touche machinalement avant la mise en veille
        if (!isAway && (wake || R() < 0.7)) p.touch = now; else p.locked = now;
      } else if (p.locked && !isAway && R() < step / (90 * S)) { // on le reprend de temps en temps pour regarder
        p.locked = 0; p.touch = now; p.unlocks += 1;
        if (p.dropped && room.players.has(p.id)) { room.players.get(p.id).connected = true; p.dropped = false; }
      }
      if (p.locked && !p.dropped && now - p.locked > DROP_AFTER) {
        p.dropped = now; const pl = room.players.get(p.id); if (pl) pl.connected = false;
        if (VERSION !== 'avant') g.onPresence?.(p.id);
      }
      if (p.dropped && room.hostId === p.id && now - p.dropped > handover) room.transferHost(p.id);
      if (p.dropped && room.players.has(p.id) && now - p.dropped > grace) {
        room.removePlayer(p.id); st.kicked += 1;
        if (room.gameInstance?.onPlayerLeft) room.gameInstance.onPlayerLeft(p.id);
        p.back = now + rnd(20, 60) * S; // « l'appli m'a sorti »
      }
      if (p.back && now > p.back && !isAway) { p.id = join(p.name); p.back = 0; p.dropped = false; p.locked = 0; p.touch = now; }
    }
    if (scenario === 'depart' && !left && now - t0 > 180 * S && n > 3) {
      left = true; const p = people[n - 1]; p.gone = true;
      if (room.players.has(p.id)) { const h = room.hostId === p.id; room.removePlayer(p.id); if (h) room.transferHost(); g.onPlayerLeft?.(p.id); }
    }
    if (scenario === 'retard' && !lateIn && now - t0 > 120 * S) { lateIn = true; people.push({ name: NAMES[n], id: join(NAMES[n]), touch: now, locked: 0, dropped: false, gone: false, taps: 0, unlocks: 0, engaged: 0, away: null }); }
    if (!room.gameInstance) break;
    if (HASARD && R() < step / (240 * S)) { // quelqu'un se met à regarder, ou revient jouer
      const p = people[Math.floor(R() * people.length)]; const off = room.watchers.has(p.id);
      if (!p.gone && room.players.has(p.id) && (off || g.playerIds.length > GAMES[gameId].minPlayers)) room.setWatching(p.id, !off);
      if (!room.gameInstance) break;
    }
    if (now > nextTune) { nextTune = now + rnd(30, 120) * S; const some = draw(gameId, n, (f) => f.live && R() < 0.4); room.tune(some); Object.assign(opts, some); if (!room.gameInstance) break; }

    // ── ce que chacun s'apprête à faire ──
    const d = drive(g, ctx);
    if (d.over) { st.done = true; break; }
    let best = Infinity; const live = new Set(); let playing = !!d.live;
    for (const c of d.acts || []) {
      const who = (c.any || [c.pid]).map(byId).filter((p) => p && !p.gone && !p.back && !(p.away && now >= p.away[0] && now < p.away[1]));
      if (!who.length) continue;
      const k = c.key || `${g.phase}:${c.pid || 'any'}:${c.type}`;
      live.add(k);
      if (!ready.has(k)) {
        // à plusieurs, c'est le plus rapide qui appuie
        let pick = null; let at = Infinity;
        for (const p of who) {
          let t = rnd(c.t[0], c.t[1]) * S;
          if (scenario === 'distrait' && p === distracted && R() < 0.33) t += rnd(20, 60) * S;
          if (p.locked) t += rnd(4, 9) * S;
          if (p.dropped) t += rnd(1, 3) * S;
          if (t < at) { at = t; pick = p; }
        }
        ready.set(k, { at: now + at, p: pick, c });
      }
      const r = ready.get(k); r.c = c;
      if (r.at < best) best = r.at;
      if (c.kind !== 'admin') playing = true;
    }
    for (const k of ready.keys()) if (!live.has(k)) ready.delete(k);
    for (const p of people) if (!p.gone && d.busy?.has(p.id)) p.engaged += 1;
    ctx.steps = (ctx.steps || 0) + 1;

    // ── on avance ──
    const dt = Math.max(50, Math.min(S, best - now)); step = dt;
    const phase = g.phase;
    if (best - now <= dt) {
      const [k, r] = [...ready].find(([, x]) => x.at === best);
      mock.timers.tick(Math.max(1, best - now));
      const el = Date.now() - now; if (playing) { st.play += el; stall = 0; } else { st.wait += el; stall += el; }
      ready.delete(k);
      if (room.gameInstance === g && g.phase === phase && room.players.has(r.p.id)) {
        const pl = room.players.get(r.p.id);
        if (r.p.dropped) { pl.connected = true; r.p.dropped = false; }
        if (r.p.locked) { r.p.locked = 0; r.p.unlocks += 1; }
        r.p.touch = Date.now(); r.p.taps += 1; st.taps += 1; if (r.c.busy) st.busyTaps += 1;
        r.c.run ? r.c.run(r.p.id) : VERSION === 'avant' ? g.handleAction(r.p.id, r.c.type, r.c.payload || {}) : room.act(r.p.id, r.c.type, r.c.payload || {});
      }
    } else {
      mock.timers.tick(dt);
      if (playing) { st.play += dt; stall = 0; } else { st.wait += dt; stall += dt; }
    }
    if (stall > st.worst) st.worst = stall;
    if (stall > 20 * S) st.stall += dt;
    if (gameId === 'blindtest') await new Promise((r) => setImmediate(r)); else if (ctx.steps % 50 === 0) await null;
  }
  const total = Date.now() - t0;
  const eng = people.filter((p) => !p.gone).map((p) => p.engaged / (ctx.steps || 1));
  try { room.gameInstance?.cleanup?.(); } catch { /* fin */ }
  return { game: gameId, n, scenario, total: total / S, play: st.play / total, wait: st.wait / total, worst: st.worst / S, stall: st.stall / S, cut: st.cut, taps: st.taps / (total / 60000) / n, busyTaps: st.busyTaps, unlocks: people.reduce((a, p) => a + p.unlocks, 0), kicked: st.kicked, engaged: eng.reduce((a, b) => a + b, 0) / eng.length, minEngaged: Math.min(...eng), done: st.done, opts, phase: room.gameInstance?.phase, extra: memo.extra || {} };
}

const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2].split(',') : Object.keys(drivers);
const reps = Number(arg('reps', 10));
const out = [];
let swallowed = 0; // erreurs rattrapées dans un minuteur : la partie continue, mais c'est un bug
const loud = console.error; console.error = (...a) => { if (/timer error/.test(a[0])) swallowed += 1; loud(...a); };
for (const id of only) {
  const sizes = (arg('sizes', id === 'werewolf' ? '6,8' : '4,5,6,8,10')).split(',').map(Number);
  for (const n of sizes) for (const sc of Object.keys(SCENARIOS)) for (let k = 0; k < reps; k++) {
    const o = { ...drivers[id].options?.(n, VERSION), ...(HASARD ? draw(id, n, () => true) : {}) };
    try { const r = await party(id, n, sc, o); if (r) out.push(r); } catch (e) { out.push({ game: id, n, scenario: sc, error: e.stack.split('\n').slice(0, 3).join(' | '), opts: o }); }
  }
}
mock.timers.reset();
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(out));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const pct = (x) => `${Math.round(x * 100)} %`.padStart(5);
if (!process.argv.includes('--quiet')) for (const id of only) for (const sc of Object.keys(SCENARIOS)) {
  const L = out.filter((r) => r.game === id && r.scenario === sc && !r.error); const E = out.filter((r) => r.game === id && r.scenario === sc && r.error);
  if (E.length) console.log(id, sc, 'ERREURS', E.length, E[0].error);
  if (!L.length) continue;
  const extra = {}; for (const r of L) for (const [k, v] of Object.entries(r.extra)) (extra[k] ||= []).push(v);
  console.log(`${id.padEnd(10)} ${sc.padEnd(9)} ${String(Math.round(med(L.map((r) => r.total)) / 6) / 10).padStart(5)} min | jeu ${pct(med(L.map((r) => r.play)))} | pire attente ${String(Math.round(med(L.map((r) => r.worst)))).padStart(4)} s (max ${Math.round(Math.max(...L.map((r) => r.worst)))}) | coupé ${med(L.map((r) => r.cut))} | éjectés ${med(L.map((r) => r.kicked))} | déverr. ${med(L.map((r) => r.unlocks))} | occupés ${pct(med(L.map((r) => r.engaged)))} | finies ${pct(L.filter((r) => r.done).length / L.length)} ${Object.entries(extra).map(([k, v]) => `${k}=${Math.round(med(v) * 10) / 10}`).join(' ')}`);
}
console.error('heures simulées', Math.round(out.reduce((a, r) => a + (r.total || 0), 0) / 3600), 'parties', out.length, 'erreurs', out.filter((r) => r.error).length + swallowed);
