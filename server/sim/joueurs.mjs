/**
 * Comment les gens jouent à chaque jeu quand ils sont dans la même pièce.
 * Un pilote regarde l'état du jeu et dit qui s'apprête à faire quoi, et en combien de temps (secondes) :
 *   kind 'play'  réfléchir, parler, mimer, voter : c'est le jeu
 *   kind 'admin' appuyer pour que ça continue : c'est de l'attente
 */
import { CHAR_BY_ID, QUESTION_BY_ID } from '../src/games/whoisit/characters.js';
import { lookup, nearest, wordAt } from '../src/games/cemantix/semantic.js';
import { examplesFor } from '../src/games/bombparty/dictionary.js';
const R = Math.random;
const pick = (a) => a[Math.floor(R() * a.length)];
const here = (g) => g.playerIds.filter((id) => g.room.players.get(id)?.connected !== false);
const all = (g) => [...g.playerIds];
const set = (a) => new Set(a);
/** Qui peut faire avancer : l'hôte, ou tout le monde si le serveur l'accepte. */
const lead = (g) => (typeof g.room.canLead === 'function' ? [...all(g), ...(g.gm ? [g.gm] : [])].filter((id) => g.room.canLead(id)) : [g.room.hostId]);
const next = (g, type, t = [3, 7], key, payload) => ({ any: lead(g), type, t, kind: 'admin', key, payload });

export const drivers = {};

// ───────── Mimes et mots ─────────
/** Secondes pour trouver une carte, ou null si l'équipe n'y arrivera pas. Calé sur les vraies parties du 30/12. */
const HARD = set(['gens', 'ecran', 'lieux', 'objets', 'manger']);
function cardTime(card, mode, rnd) {
  const hard = HARD.has(card.c);
  if (mode === 'decrire') return R() < (hard ? 0.12 : 0.06) ? null : rnd(4, hard ? 13 : 10);
  if (mode === 'mot') return R() < (hard ? 0.4 : 0.35) ? null : rnd(4, 16);
  return R() < (hard ? 0.62 : 0.2) ? null : rnd(7, hard ? 30 : 22);
}
drivers.mimes = (g, x) => {
  const m = x.memo; const e = (m.extra ||= { trouvees: 0, passees: 0, tours: 0 });
  const others = (id) => all(g).filter((p) => p !== id);
  if (g.phase === 'TEAMS') return { live: false, acts: [next(g, 'begin', [15, 30])] };
  if (g.phase === 'READY') return { acts: [{ any: x.version === 'avant' ? [g.actorId] : g.starters?.() || [g.actorId], type: 'go', t: [3, 7], kind: 'admin', key: `go${e.tours}` }] };
  if (g.phase === 'TURN') {
    if (m.no !== g.cardNo) { m.no = g.cardNo; m.t = cardTime(g.card, g.options.modes[g.roundIdx], x.rnd); }
    if (m.turnOf !== g.endsAt) { m.turnOf = g.endsAt; e.tours += 1; }
    const give = m.t === null;
    // celui qui mime a les mains prises : il s'arrête pour appuyer
    const mode = g.options.modes[g.roundIdx];
    const byActor = x.version === 'avant';
    const lag = byActor ? (mode === 'mime' ? [2, 4] : [0.7, 1.5]) : [0.5, 1.2];
    const base = give ? x.rnd(10, 16) : m.t;
    const who = byActor ? [g.actorId] : g.judges();
    if (give && g.passesLeft?.() === 0) return { live: true, busy: set(all(g)) }; // plus le droit de passer : on cherche jusqu'au bout
    return { live: true, busy: set(g._members(g.turnTeam).concat(byActor ? [] : who)), acts: [{ any: who, type: give ? 'pass' : 'found', t: [base + lag[0], base + lag[1]], busy: byActor, key: `c${g.cardNo}`, run: (id) => { e[give ? 'passees' : 'trouvees'] += 1; g.handleAction(id, give ? 'pass' : 'found', { no: g.cardNo }); } }] };
  }
  if (g.phase === 'ROUND_END') return { acts: [next(g, 'next', [5, 10], `re${g.roundIdx}`)] };
  if (g.phase === 'GAME_OVER') return { over: true };
  return { acts: [] };
};
drivers.mimes.options = () => ({});

// ───────── Sur le front ─────────
drivers.front = (g, x) => {
  const e = (x.memo.extra ||= { trouvees: 0 });
  if (g.phase === 'READY') return { acts: [{ any: x.version === 'avant' ? [g.holderId] : g.starters?.() || [g.holderId], type: 'go', t: [3, 7], kind: 'admin' }] };
  if (g.phase === 'TURN') { // un mot sur vingt est dit par erreur : une autre équipe l'annule
    const foes = g.lineup ? here(g).filter((id) => !g.sameTeam(id, g.holderId)) : [];
    if (x.memo.f !== g.cardNo) { x.memo.f = g.cardNo; x.memo.said = foes.length > 0 && R() < 0.05; }
    if (x.memo.said) return { live: true, busy: set(all(g)), acts: [{ any: foes, type: 'fault', t: [2, 6], key: `f${g.cardNo}`, run: (id) => g.handleAction(id, 'fault', { no: g.cardNo }) }] };
    return { live: true, busy: set(all(g)), acts: [{ pid: g.screenId || g.holderId, type: 'mark', t: [4, 9], key: `f${g.cardNo}`, run: (id) => { const ok = R() < 0.75 || g.passesLeft?.() === 0; if (ok) e.trouvees += 1; g.handleAction(id, 'mark', { ok, no: g.cardNo }); } }] };
  }
  if (g.phase === 'RECAP') return { acts: [{ any: [...new Set([g.holderId, ...lead(g)])], type: 'next', t: [4, 9], kind: 'admin' }] };
  return { over: g.phase === 'GAME_OVER' };
};

// ───────── Action ou vérité ─────────
drivers.verite = (g, x) => {
  const can = (id) => [...new Set([id, ...lead(g)])];
  if (g.phase === 'SPIN') return { live: true, busy: set(all(g)) };
  if (g.phase === 'CHOOSE') return { live: true, busy: set(all(g)), acts: [{ pid: g.playerId, type: 'choose', t: [2, 6], payload: { kind: pick(['verite', 'action']) }, key: `ch${g.turn}` }] };
  if (g.phase === 'PROMPT' && g.turn > 40) return { live: true, busy: set(all(g)), acts: [{ any: lead(g), type: 'finish', t: [5, 15], key: 'fin' }] }; // sans fin : on arrête quand on en a assez
  if (g.phase === 'PROMPT') { // il lance le chrono de sa carte ; un gage qui dure s'oublie de temps en temps
    const r = g.running.find((y) => y.id !== g.playerId); const m = x.memo; if (m.vt !== g.turn) { m.vt = g.turn; m.miss = !!r && R() < 0.25; }
    const extra = m.miss && r ? [{ any: here(g).filter((id) => id !== r.id), type: 'forgot', t: [5, 14], key: `of${g.turn}`, run: (id) => { m.miss = false; g.handleAction(id, 'forgot', { n: r.n }); } }] : [];
    if (m.ct !== g.turn) { m.ct = g.turn; m.fun = R(); m.clap = here(g).filter((id) => id !== g.playerId && R() < m.fun * 0.95); } // une carte plus ou moins drôle
    if (g.options.cheer) for (const id of m.clap) if (!g.cheers.has(id) && id !== g.playerId) extra.push({ pid: id, type: 'cheer', t: [6, 16], key: `cl${g.turn}${id}` });
    if (g.sec && !g.timerEnds) return { live: true, busy: set(all(g)), acts: [{ any: [g.playerId, g.playerId, ...lead(g)], type: 'timer', t: [4, 9], payload: {}, key: `ti${g.turn}` }, ...extra] };
    const w = g.sec ? Math.max(1, (g.timerEnds - x.now()) / 1000) : 0;
    return { live: true, busy: set(all(g)), acts: [{ any: [g.playerId, g.playerId, ...can(g.playerId)], type: 'done', t: g.sec ? [w + 1, w + 4] : [15, 45], payload: { ok: R() < 0.88 }, key: `pr${g.turn}` }, ...extra] };
  }
  return { over: g.phase === 'GAME_OVER' };
};

// ───────── Qui suis-je ? en équipes ─────────
/** Les paires parlent en continu. Une carte inconnue du devineur ne sera jamais trouvée. */
const UNKNOWN = (card, v) => { const p = card.char ? (v === 'avant' ? 0.4 : 0.08) : v === 'avant' ? 0.22 : 0.06; return R() < p; };
drivers.quisuisje = (g, x) => {
  const m = x.memo; const e = (m.extra ||= { trouvees: 0, ratees: 0, secondes: 0 });
  const everyone = [...all(g), ...(g.gm ? [g.gm] : [])];
  if (g.phase === 'PREP') return { live: true, busy: set(all(g)), acts: g.teams.map((_, i) => i).filter((i) => !g.picked.has(i)).map((i) => ({ any: everyone.filter((id) => g._picks(id).includes(i)), type: 'pickDone', t: [10, 30], key: `pk${g.round}${i}` })) };
  if (g.phase === 'READY') return { busy: set(all(g)), acts: [{ any: everyone.filter((id) => g._canGo(id)), type: 'go', t: [3, 8], kind: 'admin', key: `go${g.round}${g.turn}` }] };
  if (g.phase === 'RESULT') { if (m.res !== g.round) { m.res = g.round; for (const r of g.result.rows) { if (r.ms === null) e.ratees += 1; else { e.trouvees += 1; e.secondes += r.ms / 1000; } } } return talk(g, 'next', [6, 14], `n${g.round}`); }
  if (g.phase === 'GAME_OVER') { e.secondes = e.trouvees ? e.secondes / e.trouvees : 0; return { over: true }; }
  if (g.phase !== 'PLAY') return {};
  if (m.round !== g.round) { m.round = g.round; m.last = x.now(); m.done = {}; }
  const dt = x.now() - m.last; m.last = x.now();
  const acts = [];
  g.teams.forEach((t, i) => {
    const k = `${i}${t.card.w}`; const d = (m.done[k] ||= { v: 0, need: x.rnd(45, 150) * 1000, unknown: UNKNOWN(t.card, 'apres') });
    if (t.since === null) return;
    // la catégorie est donnée d'entrée ; chaque indice accélère la recherche
    if (!d.unknown || t.hint >= 3) d.v += dt * [1.25, 2, 3.2, 6][t.hint];
    const who = everyone.filter((id) => id !== t.guesserId && g._answers(t, id));
    if (d.v >= d.need) acts.push({ any: who, type: 'answer', t: [1.5, 4], key: `ok${g.round}${k}`, run: (id) => g.handleAction(id, 'answer', { t: i, n: t.q, v: 'found' }) });
    else if (g.options.pace === 'tour') acts.push({ any: who, type: 'answer', t: [8, 22], key: `no${g.round}${i}${t.q}`, run: (id) => g.handleAction(id, 'answer', { t: i, n: t.q, v: R() < 0.4 ? 'yes' : 'no' }) });
    else if (d.unknown && t.swaps < g.options.swaps) acts.push({ any: who, type: 'swap', t: [15, 40], key: `sw${g.round}${k}`, payload: { t: i } });
    if (g.clock(t) > 420_000) acts.push({ any: who, type: 'giveUp', t: [5, 20], key: `ab${g.round}${i}`, run: () => g.handleAction(t.guesserId, 'giveUp', { t: i }) });
  });
  return { live: true, busy: set(all(g).filter((id) => id !== g.masterId)), acts };
};
drivers.quisuisje.options = () => ({});

// ───────── Qui de nous ? · Le Bluff · Dés · Dessin ─────────
drivers.quidenous = (g) => {
  if (g.phase === 'VOTE') return { live: true, busy: set(all(g)), acts: here(g).filter((id) => !g.votes.has(id)).map((id) => ({ pid: id, type: 'vote', t: [3, 11], key: `v${g.n ?? g.i ?? ''}${id}`, run: (p) => { const q = g.getPublicState(); g.handleAction(p, 'vote', { v: q.question.t === 'qui' ? pick(q.targets.filter((id) => g.options.self !== false || id !== p)) : pick(['a', 'b']) }); } })) };
  if (g.phase === 'RESULT') return talk(g, 'next', [6, 14], `r${g.getPublicState().n}`);
  return { over: g.phase === 'GAME_OVER' };
};
/** On commente le résultat (c'est du jeu), puis quelqu'un appuie. */
const seen = new WeakMap();
function talk(g, type, t, key, payload) {
  const s = seen.get(g) || {}; if (s.key !== key) { s.key = key; s.at = Date.now(); s.len = (t[0] + R() * (t[1] - t[0])) * 1000; seen.set(g, s); }
  const chatting = Date.now() - s.at < s.len;
  return { live: chatting, busy: chatting ? set(all(g)) : set([]), acts: chatting ? [] : [next(g, type, [2, 6], `${key}!`, payload)] };
}
drivers.bluff = (g, x) => {
  const p = g.getPublicState(); const m = x.memo;
  // de vrais bluffs : les fausses pistes d'autres questions, pour avoir des réponses de toutes les formes
  if (g.phase === 'WRITE') return { live: true, busy: set(all(g)), acts: here(g).filter((id) => !p.doneIds.includes(id)).map((id) => ({ pid: id, type: 'lie', t: [14, 46], key: `w${p.round}${id}`, run: (q) => { g.handleAction(q, 'lie', { text: m.lies?.[p.round]?.[q] || pick(pick(g.deck).decoys) }); if (!g.lies.has(q)) g.handleAction(q, 'lie', { text: `un machin ${Math.floor(R() * 99)}` }); } })) };
  if (g.phase === 'VOTE') return { live: true, busy: set(all(g)), acts: here(g).filter((id) => !p.doneIds.includes(id)).map((id) => ({ pid: id, type: 'vote', t: [6, 24], key: `v${p.round}${id}`, run: (q) => { const v = g.getPrivateStateFor(q); const c = p.choices.map((_, i) => i).filter((i) => i !== v.mine && !v.mates.includes(i)); const t = g.choices.findIndex((y) => y.truth); g.handleAction(q, 'vote', { i: R() < 0.25 ? t : pick(c) }); } })) };
  if (g.phase === 'REVEAL' && !p.shown) return { live: true, busy: set(all(g)), acts: [] };
  if (g.phase === 'REVEAL') return talk(g, 'next', [6, 15], `r${p.round}`);
  return { over: g.phase === 'GAME_OVER' };
};
drivers.des = (g, x) => {
  const p = g.getPublicState(); const m = (x.memo.des ||= { key: null });
  if (g.phase === 'BID') {
    const key = `b${p.round}${p.turnId}${p.bid?.count}${p.bid?.face}`;
    if (m.key !== key) { // une seule décision par tour, avec ses propres dés
      m.key = key; const mine = g.dice.get(p.turnId) || []; const w = g.options.wild; const odds = w ? 1 / 3 : 1 / 6; const has = (f) => mine.filter((d) => d === f || (w && f !== 1 && d === 1)).length;
      const expect = (f) => has(f) + (p.total - mine.length) * (f === 1 && w ? 1 / 6 : odds); const gap = p.bid ? p.bid.count - expect(p.bid.face) : -9;
      const faces = [2, 3, 4, 5, 6, ...(p.bid ? [1] : [])].filter((f) => p.mins[f - 1] <= p.total).sort((a, b) => (p.mins[a - 1] - expect(a)) - (p.mins[b - 1] - expect(b)));
      const room = faces.length ? expect(faces[0]) - p.mins[faces[0] - 1] : -9;
      const call = p.bid && (!faces.length || gap > 1.2 || (room < -0.6 && gap > 0.2) || (gap > 0 && R() < 0.25));
      const exact = call && g.options.exact && Math.abs(gap) < 0.7 && R() < 0.35;
      const face = R() < 0.2 && faces.length > 1 ? faces[1] : faces[0]; // de temps en temps, un bluff
      m.do = call ? { type: exact ? 'exact' : 'liar' } : { type: 'bid', payload: { face, count: Math.min(p.total, p.mins[face - 1] + (!p.bid ? Math.max(0, Math.round(expect(face)) - 2) : R() < 0.15 ? 1 : 0)) } };
    }
    const ghosts = g.order.filter((id) => g.isGhost(id) && !g.bets.has(id) && here(g).includes(id));
    return { live: true, busy: set(all(g)), acts: [{ pid: p.turnId, t: [4, 12], key, ...m.do }, ...ghosts.map((id) => ({ pid: id, type: 'bet', t: [3, 14], key: `g${p.round}${id}`, payload: { id: pick(g.alive()) } }))] };
  }
  if (g.phase === 'REVEAL') return talk(g, 'next', [9, 15], `r${p.round}`); // on compte les dés, on râle
  return { over: g.phase === 'GAME_OVER' };
};
drivers.dessin = (g, x) => {
  const m = x.memo; const p = g.getPublicState();
  if (g.phase === 'CHOOSE') return { live: true, busy: set([g.drawerId]), acts: [{ pid: g.drawerId, type: 'choose', t: [3, 8], payload: { i: 0 }, key: `c${p.turn}` }] };
  if (g.phase === 'DRAW') { // son équipe trouve le plus souvent ; après la moitié du temps, l'autre camp peut voler
    if (m.k !== p.turn) { m.k = p.turn; const own = g.lineup ? here(g).filter((q) => q !== g.drawerId && g.sameTeam(q, g.drawerId)) : here(g).filter((q) => q !== g.drawerId); const foes = g.lineup ? here(g).filter((q) => !g.sameTeam(q, g.drawerId)) : [];
      const s1 = x.rnd(10, 75); const s2 = g.options.drawSec / 2 + x.rnd(3, 60); const steal = foes.length && s2 < s1; m.who = pick(steal ? foes : own); m.at = x.now() + (steal ? s2 : s1) * 1000; }
    const d = x.people.find((q) => q.id === g.drawerId); if (d) d.touch = x.now(); // il dessine
    if (!g.options.oral) return { live: true, busy: set(all(g)), acts: x.now() > m.at && m.who ? [{ pid: m.who, type: 'guess', t: [1, 3], key: `g${p.turn}${p.foundIds.length}`, run: (id) => { g.handleAction(id, 'guess', { text: g.word }); m.who = pick(here(g).filter((q) => q !== g.drawerId && !g.found.has(q))); m.at = x.now() + x.rnd(2, 20) * 1000; } }] : [] };
    return { live: true, busy: set(all(g)), acts: m.who && x.now() > m.at ? [{ any: [g.drawerId, g.drawerId, ...lead(g)], type: 'award', t: [1, 3], key: `a${p.turn}`, run: (id) => g.handleAction(id, 'award', { id: m.who }) }] : [] };
  }
  if (g.phase === 'REVEAL') return { live: true, busy: set(all(g)) };
  return { over: g.phase === 'GAME_OVER' };
};

// ───────── Imposteur ─────────
drivers.imposter = (g, x) => {
  const m = x.memo; const p = g.getPublicState(); const e = (m.extra ||= { manches: 0 });
  if (g.phase === 'REVEAL') return { live: true, busy: set(all(g)), acts: here(g).filter((id) => !p.readyIds.includes(id) && g.speakingOrder.includes(id)).map((id) => ({ pid: id, type: 'ready', t: [4, 9], key: `r${p.round}${id}` })) };
  if (g.phase === 'DESCRIBE') {
    const id = p.currentSpeakerId; const n = Object.values(p.descriptions).flat().length; const k = `d${p.round}-${p.speakingRound}-${n}`;
    if (m.k !== k) { m.k = k; m.until = x.now() + x.rnd(5, 13) * 1000; m.forget = R() < 0.35; }
    const talking = x.now() < m.until;
    // il a parlé ; il (ou l'hôte) doit encore appuyer, et on oublie souvent
    return { live: talking, busy: talking ? set(all(g)) : set([]), acts: talking ? [] : [{ any: [...new Set([id, ...lead(g)])], type: 'spoke', t: m.forget ? [5, 11] : [0.8, 2.5], kind: 'admin', key: `${k}!` }] };
  }
  if (g.phase === 'ROUND_END') return talk(g, 'startVote', [15, 40], `e${p.round}-${p.speakingRound}`);
  if (g.phase === 'VOTE') return { live: true, busy: set(all(g)), acts: here(g).filter((id) => p.voterIds.includes(id) && !p.votedIds.includes(id)).map((id) => ({ pid: id, type: 'castVote', t: [5, 18], key: `v${p.round}${id}`, run: (q) => { const others = p.voterIds.filter((z) => z !== q); const guess = (real, no) => { const l = others.filter((z) => z !== no); return R() < 0.5 && l.includes(real) ? real : pick(l); }; const a = guess([...g.imposterIds][0], null); g.handleAction(q, 'castVote', { targetId: a, ...(g.mrWhiteActive ? { mrWhiteTargetId: guess(g.mrWhiteId, a) } : {}) }); } })) };
  if (g.phase === 'MR_WHITE_GUESS') return { live: true, acts: [{ pid: p.mrWhiteId, type: 'mrWhiteGuess', t: [8, 20], payload: { guess: 'x' } }] };
  if (g.phase === 'RESULTS') { if (p.round >= 3) return { over: true }; const r = talk(g, 'nextMatch', [10, 20], `f${p.round}`); if (m.f !== p.round) { m.f = p.round; e.manches += 1; } return r; }
  return {};
};

// ───────── Quiz · Petit Bac ─────────
drivers.quiz = (g, x) => {
  const p = g.getPublicState();
  if (p.buzzer) {
    const m = x.memo; const k = `${g.gameNo}-${g.currentIdx}`;
    if (m.q !== k) { m.q = k; m.lost = R() < 0.2; }
    if (g.phase === 'BUZZ') {
      const can = here(g).filter((id) => !g.out.has(g.side(id))); const acts = [];
      if (p.reading) acts.push({ ...next(g, 'read', [4, 9], `rd${k}`) });
      if (!m.lost && can.length && !p.reading) acts.push({ any: can, type: 'buzz', t: [2, 12], key: `bz${k}-${g.buzzNo}` });
      if (m.lost && !p.reading) acts.push(next(g, R() < 0.5 ? 'choices' : 'giveUp', [12, 25], `gu${k}`));
      return { live: true, busy: set(all(g)), acts };
    }
    if (g.phase === 'ANSWER') { const j = [...all(g), ...(g.gm ? [g.gm] : [])].filter((id) => g.canJudge(id)); return { live: true, busy: set(all(g)), acts: [{ any: j, type: 'judge', t: [3, 8], kind: 'admin', key: `ju${k}-${g.buzzNo}`, run: (id) => g.handleAction(id, 'judge', { ok: R() < 0.6, no: g.buzzNo }) }] }; }
    if (g.phase === 'REVEAL') return talk(g, 'next', [4, 9], `q${k}`);
    return { live: g.phase !== 'PODIUM', busy: set(all(g)), over: g.phase === 'PODIUM' };
  }
  if (g.phase === 'QUESTION') return { live: true, busy: set(all(g)), acts: here(g).filter((id) => p.expectedIds.includes(id) && !p.answeredIds.includes(id)).map((id) => ({ pid: id, type: 'answer', t: [4, 15], payload: { idx: Math.floor(R() * p.answers.length) }, key: `q${p.currentIdx}${id}` })) };
  if (g.phase === 'REVEAL' && !g.revealMs) return talk(g, 'next', [5, 12], `q${p.currentIdx}`); // on passe à la main
  return { live: g.phase !== 'PODIUM', busy: set(all(g)), over: g.phase === 'PODIUM' };
};
drivers.petitbac = (g, x) => {
  const p = g.getPublicState(); const m = x.memo;
  if (g.phase === 'ROUND_INTRO') return { live: true, busy: set(all(g)) };
  if (g.phase === 'WRITING') {
    for (const q of x.people) if (!q.gone && !q.locked) q.touch = x.now(); // tout le monde tape
    if (m.r !== p.round) { m.r = p.round; m.pace = new Map(all(g).map((id) => [id, x.rnd(3, 11)])); }
    const w = here(g).filter((id) => !p.submittedIds.includes(id) && g.scores.has(id));
    // chacun écrit un mot après l'autre, puis crie STOP s'il a tout, ou dit qu'il a fini
    return { live: true, busy: set(all(g)), acts: w.map((id) => {
      const mine = g.answers.get(id) || {}; const c = p.categories.find((z) => !(z.id in mine)); const t = m.pace.get(id) || 7;
      if (c) return { pid: id, type: 's', t: [t * 0.5, t * 1.6], key: `s${p.round}${id}${c.id}`, run: (q) => g.handleAction(q, 'submitAnswer', { category: c.id, value: g.__words?.(q, c.id) ?? (R() < 0.1 ? '' : `${p.currentLetter}mot${Math.floor(R() * 99)}`) }) };
      const full = p.categories.every((z) => (mine[z.id] || '').length > 1) && !p.stopperId && p.options.stopMode === 'anyFull';
      return { pid: id, type: full ? 'stopRound' : 'submitAll', t: [0.5, 3], key: `f${p.round}${id}${full}` };
    }) };
  }
  if (g.phase === 'VALIDATING') return p.page === null ? talk(g, 'forceScoring', [18, 40], `v${p.round}`) : p.page < p.categories.length - 1 ? talk(g, 'page', [5, 11], `v${p.round}-${p.page}`, { to: p.page + 1 }) : talk(g, 'forceScoring', [5, 11], `v${p.round}`);
  if (g.phase === 'SCORING') return p.round >= p.totalRounds && !p.canContinue ? talk(g, 'nextRound', [6, 12], `s${p.round}`) : talk(g, 'nextRound', [6, 12], `s${p.round}`);
  return { over: g.phase === 'PODIUM' };
};

// ───────── Bombe · Cémantix ─────────
drivers.bombparty = (g, x) => {
  const p = g.getPublicState();
  if (g.phase === 'COUNTDOWN') return { live: true };
  if (g.phase === 'PLAYING' && !g.options.oral) { // il écrit : un mot courant, parfois un mot faux d'abord, parfois rien
    const m = x.memo; const k = `${p.turnStartedAt}${p.holderId}`; if (m.bp !== k) { m.bp = k; const l = examplesFor(p.syllable, 12, g.used); m.word = l.length && R() < 0.93 ? pick(l) : null; m.bad = R() < 0.15; m.slow = R() < 0.25; }
    const word = m.bad ? `${p.syllable}zz` : m.word; if (!word) return { live: true, busy: set([p.holderId]) };
    return { live: true, busy: set([p.holderId]), acts: [{ pid: p.holderId, type: 'submitWord', t: m.slow ? [8, 20] : [2.5, 8], key: `w${k}${m.bad}`, run: (q) => { m.bad = false; g.handleAction(q, 'submitWord', { word }); } }] };
  }
  if (g.phase === 'PLAYING') return { live: true, busy: set(g._aliveIds()), acts: [{ pid: p.holderId, type: 'said', t: R() < 0.8 ? [1.5, 7] : [8, 20], key: `s${p.turnStartedAt}${p.holderId}` }] };
  return { over: g.phase === 'GAME_OVER' };
};
// Des gens qui cherchent : au début des mots de tous les jours, puis le voisinage de leurs meilleurs mots
const CX_START = 'maison animal voiture amour travail musique manger école corps nature ville argent temps guerre sport enfant couleur mer livre ordinateur vêtement fruit roi santé film voyage outil religion hiver cuisine peur lumière métal papier plante bateau politique jeu famille médecin'.split(' ');
const cxNear = new Map();
const cxAround = (i) => { if (!cxNear.has(i)) { if (cxNear.size > 400) cxNear.clear(); cxNear.set(i, nearest(i, 45).map((n) => n.index)); } return cxNear.get(i); };
function cxGuess(g, id) {
  if (g.letters && R() < 0.03 * g.letters) return g.secret; // les lettres aident vraiment
  const pool = [...(g.options.mode === 'equipe' ? g.teamGuesses : g._poolOf(id)).values()]; const seen = new Set(pool.map((x) => x.index));
  const best = [...pool, ...g.hints.map((h) => ({ index: lookup(h.word), temp: h.temp }))].sort((a, b) => b.temp - a.temp).slice(0, 4);
  if (pool.length < 10 || R() < 0.12) { const w = CX_START.map(lookup).filter((i) => i >= 0 && !seen.has(i)); if (w.length) return pick(w); }
  for (let k = 0; k < 6; k++) { const b = best[Math.floor(R() * R() * best.length)]; if (!b) break; const l = cxAround(b.index).filter((i) => !seen.has(i)); if (l.length) return l[Math.floor(R() * R() * l.length)]; }
  return Math.floor(R() * 4000);
}
drivers.cemantix = (g, x) => {
  if (g.phase !== 'PLAYING') return { over: true };
  const m = x.memo; m.t0 ||= x.now(); m.n ||= {}; if (x.now() - m.t0 > (g.lineup || g.options.mode === 'equipe' ? 45 : 25) * 60_000) return { over: true }; // ils demandent le mot
  const ids = here(g).filter((id) => !g.players.get(id)?.foundAt);
  return { live: true, busy: set(ids), acts: ids.map((id) => ({ pid: id, type: 'guess', t: [9, 26], key: `${id}${m.n[id] || 0}`, run: (q) => { m.n[q] = (m.n[q] || 0) + 1; g.handleAction(q, 'guess', { word: wordAt(cxGuess(g, q)) }); } })) };
};

// ───────── Codenames ─────────
drivers.codenames = (g, x) => {
  const p = g.getPublicState(); const m = x.memo;
  if (g.phase === 'TEAMS') { if (!p.teamsReady) { g.handleAction(g.room.hostId, 'randomTeams', {}); } return { acts: [next(g, 'startRound', [15, 30])] }; }
  if (g.phase === 'GAME_OVER') return { over: true };
  const t = p.turn; const team = p.players.filter((q) => q.team === t.team);
  if (t.stage === 'CLUE') return { live: true, busy: set([p.spies[t.team]]), acts: [{ pid: p.spies[t.team], type: 'giveClue', t: p.history.some((h) => h.team === t.team) ? [18, 62] : [35, 95], payload: { count: 1 + Math.floor(R() * 3) }, key: `c${p.history.length}` }] };
  const agents = team.filter((q) => q.role === 'agent').map((q) => q.id); const left = p.board.filter((c) => !c.revealed).length; const last = p.history.at(-1); const done = last.guesses.length >= last.count;
  return { live: true, busy: set(agents), acts: [{ any: agents, type: done ? 'endTurn' : 'reveal', t: done ? [2, 6] : [8, 28], key: `g${left}`, run: (id) => { if (done) return g.handleAction(id, 'endTurn', {}); const good = R() < 0.75; const c = g.board.map((b, i) => ({ b, i })).filter(({ b }) => !b.revealed && (good ? b.color === t.team : b.color !== 'assassin')); return g.handleAction(id, 'reveal', { index: pick(c).i }); } }] };
};

// ───────── Blind Test (buzzer, à voix haute) ─────────
drivers.blindtest = (g, x) => {
  const p = g.getPublicState(); const m = x.memo;
  if (g.phase === 'PODIUM') return { over: true };
  if (g.phase === 'LOADING') return { live: false };
  if (g.phase !== 'ROUND') return { live: true, busy: set(all(g)) };
  if (!p.buzz) {
    if (m.i !== p.roundIdx) { m.i = p.roundIdx; m.know = R() < 0.88; m.at = x.now() + x.rnd(3, 14) * 1000; }
    return { live: true, busy: set(all(g)), acts: m.know && x.now() > m.at ? [{ any: here(g).filter((id) => !p.lockedOut.includes(id)), type: 'buzz', t: [0.5, 2], key: `b${p.roundIdx}-${p.lockedOut.length}` }] : [] };
  }
  const n = `${p.roundIdx}-${p.lockedOut.length}`; const ok = { ok: R() < 0.75 };
  if (g.judge) return { live: true, busy: set([p.buzz.playerId]), acts: [{ pid: g.judge, type: 'judge', t: [2.5, 7], payload: ok, key: `j${n}` }] };
  if (!p.buzz.said) return { live: true, busy: set(all(g)), acts: [{ pid: p.buzz.playerId, type: 'said', t: [2, 6], key: `s${n}` }] };
  return { live: false, acts: [{ any: g.options.miss === 'fin' ? here(g).filter((id) => id !== p.buzz.playerId) : [p.buzz.playerId], type: 'judge', t: [1.5, 5], payload: ok, kind: 'admin', key: `j${n}` }] };
};
drivers.blindtest.options = () => ({ answerMode: 'buzzer', nbRounds: 10 });

// ───────── Liar's Bar ─────────
drivers.liarsbar = (g, x) => {
  const p = g.getPublicState(); const m = x.memo;
  if (g.phase === 'GAME_OVER') return { over: true };
  if (g.phase !== 'TURN') return { live: true, busy: set(all(g)) };
  const id = p.currentId; const hand = g.hands.get(id) || []; const k = `t${p.round}${id}${p.lastPlay?.at}`;
  // on doute davantage d'une grosse pose, et des derniers tours d'une manche
  const doubt = p.lastPlay ? 0.1 + 0.12 * (p.lastPlay.count - 1) + (p.pile > p.seats.filter((s) => s.alive).length * 2 ? 0.15 : 0) : 0;
  if (m.lb !== k) { m.lb = k; const foes = g.options.accuseMode === 'anyone' && p.lastPlay ? here(g).filter((q) => g.alive.has(q) && q !== id && q !== p.lastPlay.by && !g.sameTeam(q, p.lastPlay.by)) : []; m.shout = foes.length && R() < doubt ? pick(foes) : null; m.call = R() < doubt * 1.6; }
  const good = hand.filter((c) => c.rank === p.tableCard || c.rank === 'J'); const n = 1 + Math.floor(R() * R() * 3);
  const cards = (good.length && R() < 0.65 ? good : hand).slice(0, n).map((c) => c.id);
  const acts = [{ pid: id, type: 'x', t: [5, 14], key: k, run: (q) => { if (p.lastPlay && (p.mustAccuse || m.call)) g.handleAction(q, 'liar', {}); else g.handleAction(q, 'play', { cardIds: cards }); } }];
  if (m.shout) acts.push({ pid: m.shout, type: 'liar', t: [1.5, 6], key: `l${k}` });
  return { live: true, busy: set(all(g)), acts };
};

// ───────── Qui est-ce ? (chacun pour soi, à voix haute) ─────────
drivers.whoisit = (g, x) => {
  const p = g.getPublicState(); const m = x.memo; const e = (m.extra ||= { questions: 0 });
  if (g.phase === 'GAME_OVER') return { over: true };
  if (g.phase === 'WAIT_ANSWER') return { live: true, busy: set(all(g)), acts: [{ any: here(g).filter((id) => g._canAnswer(id)), type: 'answer', t: [1.5, 5], payload: { answer: pick(['yes', 'no']) }, key: `a${e.questions}` }] };
  if (g.phase === 'PLAY' && g.sides) { // duel : une question qui coupe en deux, un nom quand il ne reste presque personne
    const side = p.turnId; const foe = side === 'A' ? 'B' : 'A'; const id = g._asker(side); const down = g.flips.get(side); const up = g.board.filter((c) => !down.has(c)); const k = `d${p.round}-${g.log.length}`;
    if (!id) return { live: true };
    const cut = g._useful([...down]).map((q) => ({ q, n: Math.abs(up.filter((c) => QUESTION_BY_ID.get(q).test(CHAR_BY_ID.get(c))).length / up.length - 0.5) })).sort((a, b) => a.n - b.n);
    if (m.plan?.k !== k) { const q = cut[Math.floor(R() * R() * Math.min(6, cut.length))]?.q; m.plan = { k, q, aloud: R() < 0.75, name: up.length <= 1 || !q || (up.length === 2 && R() < 0.5) }; } // décidé une fois par tour
    const { q, name } = m.plan;
    const foes = g.sides[foe].members.filter((y) => g.room.players.get(y)?.connected);
    if (!name && p.options.oral && foes.length && m.plan.aloud) { // réunis : question à voix haute, l'autre camp répond, l'équipe abaisse ses visages à la main
      return { live: true, busy: set(all(g)), acts: [{ any: foes, type: 'answer', t: [9, 26], key: k, run: (w) => {
        e.questions += 1; const test = QUESTION_BY_ID.get(q).test; const yes = !!test(CHAR_BY_ID.get(g.sides[foe].secret)); g.handleAction(w, 'answer', { answer: yes ? 'yes' : 'no' });
        const mates = g.sides[side].members; g.board.forEach((c, i) => { if (!!test(CHAR_BY_ID.get(c)) !== yes) g.handleAction(mates[i % mates.length], 'flip', { charId: c, down: true }); });
      } }] };
    }
    return { live: true, busy: set(all(g)), acts: [{ pid: id, type: name ? 'guess' : 'ask', t: [8, 24], key: k, run: (w) => { e.questions += 1; if (name) g.handleAction(w, 'guess', { charId: pick(up.length ? up : g.board) }); else g.handleAction(w, 'ask', { qid: q }); } }] };
  }
  if (g.phase === 'PLAY') {
    const id = p.turnId; const k = `t${e.questions}${id}`; m.count ||= {}; m.count[id] ||= 0; m.need ||= {}; m.need[id] ||= Math.round(x.rnd(7, 16));
    return { live: true, busy: set(all(g)), acts: [{ pid: id, type: 'ask', t: [5, 14], key: k, run: (q) => { e.questions += 1; m.count[id] += 1; if (m.count[id] >= m.need[id]) g.handleAction(q, 'guess', { charId: g.secrets.get(id) }); else g.handleAction(q, 'ask', { oral: true }); } }, ...(lead(g).includes(id) ? [] : [{ any: lead(g), type: 'skip', t: [35, 60], kind: 'admin', key: `${k}s` }])] };
  }
  return { live: g.phase === 'RESULT' };
};
drivers.whoisit.options = () => ({ mode: R() < 0.7 ? 'duel' : 'postit', wrongGuess: 'skip' });

// ───────── Téléphone dessiné ─────────
drivers.telephone = (g, x) => {
  const p = g.getPublicState(); const e = (x.memo.extra ||= { appuisAlbum: 0 });
  if (g.phase === 'ALBUM') {
    if (p.finished) return { over: true };
    const k = `al${p.albumIdx}-${p.entries.length}`; e.k = undefined;
    const r = talk(g, 'albumNext', [2.5, 6], k); return r; // tout le monde, ou le maître du jeu seul s'il anime
  }
  const t = { WRITE: [12, 40], DRAW: [30, 75], GUESS: [8, 25] }[g.phase];
  for (const q of x.people) if (!q.gone && !q.locked && !p.doneIds.includes(q.id)) q.touch = x.now();
  const todo = here(g).filter((id) => p.requiredIds.includes(id) && !p.doneIds.includes(id));
  return { live: true, busy: set(todo), acts: todo.map((id) => ({ pid: id, type: g.phase === 'DRAW' ? 'submitDrawing' : 'submitText', t, key: `s${p.step}${id}`, run: (q) => (g.phase === 'DRAW' ? g.handleAction(q, 'submitDrawing', { step: p.step, strokes: [{ t: 's', c: '#000', w: 6, p: [10, 10, 50, 50, 90, 20] }] }) : g.handleAction(q, 'submitText', { step: p.step, text: 'un chat sur un vélo' })) })) };
};

// ───────── Loup-Garou ─────────
drivers.werewolf = (g, x) => {
  const p = g.getPublicState(); const m = x.memo; const alive = [...g.alive]; const role = (r) => alive.filter((id) => g.assignments.get(id) === r);
  const any = (ids) => pick(alive.filter((q) => !ids.includes(q)));
  if (g.phase === 'GAME_OVER') return { over: true };
  if (g.phase === 'DEAL') return { live: true, busy: set(all(g)), acts: here(g).filter((id) => !p.readyIds.includes(id)).map((id) => ({ pid: id, type: 'ready', t: [5, 12], key: `r${id}` })) };
  if (g.phase === 'NIGHT') {
    const k = `n${p.night}${p.step}`; const act = (ids, type, pay, t = [5, 14]) => ({ live: true, busy: set(ids), acts: ids.filter((id) => here(g).includes(id)).map((id) => ({ pid: id, type, t, key: k + id, run: (q) => g.handleAction(q, type, pay(q)) })) });
    if (m.night !== k) { m.night = k; m.acted = new Set(); }
    const todo = (ids) => ids.filter((id) => !m.acted.has(id)); const once = (f) => (q) => { m.acted.add(q); return f(q); };
    if (p.step === 'WOLVES') { const w = alive.filter((id) => ['loup_garou', 'loup_blanc'].includes(g.assignments.get(id))); m.victim = m.vk === k ? m.victim : any(w); m.vk = k; return act(todo(w), 'wolfVote', once(() => ({ targetId: m.victim }))); }
    if (p.step === 'SEER') return act(todo(role('voyante')), 'seer', once((q) => ({ targetId: any([q]) })));
    if (p.step === 'WITCH') return act(todo(role('sorciere')), 'witch', once(() => ({ heal: false, killId: null })));
    if (p.step === 'GUARD') return act(todo(role('garde')), 'guard', once((q) => ({ targetId: any([g.guardLast]) })));
    return { live: false };
  }
  if (g.phase === 'HUNTER') return { live: true, acts: [{ pid: g.hunterId, type: 'hunter', t: [5, 14], payload: { targetId: any([g.hunterId]) } }] };
  if (g.phase === 'SUCCESSION') return { live: true, acts: [{ pid: g.successionFrom, type: 'succession', t: [5, 12], payload: { targetId: any([g.successionFrom]) } }] };
  if (g.phase === 'MAYOR_ELECTION') return { live: true, busy: set(alive), acts: here(g).filter((id) => alive.includes(id) && !g.mayorVotes.has(id)).map((id) => ({ pid: id, type: 'mayorVote', t: [10, 30], payload: { targetId: any([]) }, key: `m${id}` })) };
  if (g.phase === 'DEBATE' || g.phase === 'RUNOFF') {
    const k = `d${p.night}${g.phase}`; if (m.d !== k) { m.d = k; m.at = x.now() + x.rnd(60, 130) * 1000; }
    return { live: true, busy: set(alive), acts: x.now() < m.at ? [] : here(g).filter((id) => alive.includes(id) && !g.votes.has(id) && g._canVote(id)).map((id) => ({ pid: id, type: 'vote', t: [3, 14], key: k + id, run: (q) => { const c = (g.candidates || alive).filter((z) => z !== q); g.handleAction(q, 'vote', { targetId: pick(c) }); } })) };
  }
  if (g.phase === 'TIEBREAK') return { live: true, acts: [{ pid: g.mayorId, type: 'tiebreak', t: [4, 12], payload: { targetId: pick(g.candidates) } }] };
  return { live: true, busy: set(all(g)) };
};
{ // mené par le maître du jeu : il lit, attend que chacun ait joué, puis passe à la suite
  const free = drivers.werewolf;
  drivers.werewolf = (g, x) => {
    const r = free(g, x); const l = !r.over && g.led ? g.getMasterState().led : null;
    if (l?.done) { r.live = true; (r.acts ||= []).push({ pid: g.gm, type: 'skip', t: ['MORNING', 'EXECUTION'].includes(g.phase) ? [9, 18] : [5, 12], key: `s${g.phase}${g.night}${g.step}` }); }
    return r;
  };
}
drivers.werewolf.options = (n) => ({ wolves: n >= 7 ? 2 : 1, roles: ['voyante', 'sorciere', 'chasseur'].slice(0, n - 3) });
