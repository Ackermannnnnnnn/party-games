import { TableGame, customCards } from '../kit/TableGame.js';
import { DEFAULT_DECKS, cardsOf, cleanDecks, listDecks, maskOf } from './cards.js';
import { freshOrder, markSeen } from '../kit/fresh.js';
import { between, oneOf, yes } from '../kit/settings.js';

/**
 * Qui suis-je ? contre la montre : un joueur a une carte sur le front et doit trouver qui il est. Chaque équipe a son
 * chrono et va jusqu'au bout : qu'une équipe trouve n'empêche jamais les autres de jouer. À la fin de la manche, le
 * plus rapide marque le plus.
 *
 * Déroulement (`pace`) :
 *   chrono    une équipe passe après l'autre ; la suivante voit le temps à battre
 *   tour      question par question, à la pendule : ton chrono ne tourne que quand c'est à toi (oui : rejoue, non : aux autres)
 *   ensemble  toutes les équipes cherchent en même temps
 *
 * Qui joue avec qui :
 *   équipes composées avant la partie (duos, trios, deux camps…), ou chacun pour soi : les autres répondent
 *   `format: tournant` : les duos changent à chaque manche ; à nombre impair, un joueur différent choisit les cartes
 *
 * PREP (on choisit les cartes) → READY (à qui le tour ?) → PLAY → … → RESULT → … → GAME_OVER
 * La carte d'un devineur n'est jamais dans l'état public ; il ne la reçoit que réunis, pour l'afficher sur son front.
 */
const PREP_MS = 90_000;
const RESULT_MS = 180_000;
const SWAP_MS = 10_000;               // changer de carte coûte dix secondes
const MAX_SECS = [0, 60, 90, 120, 180, 240, 300, 420]; // 0 : jusqu'à ce que quelqu'un trouve
const NO_LIMIT_HINTS = 240_000;       // sans limite, les indices tombent comme pour une manche de 4 minutes
// première lettre, forme du mot, une lettre sur deux : part du temps de l'équipe
// parts du temps maximum : 1re lettre, longueur du mot, une lettre sur deux. « Normal » n'aide que ceux qui sont bloqués.
const HINT_PACE = { aucun: [], lent: [0.75], normal: [0.6, 0.8], rapide: [0.33, 0.55, 0.75] };
const DEFAULTS = { format: 'fixe', pace: 'chrono', laps: 1, decks: DEFAULT_DECKS, picker: 'app', maxSec: 180, hints: 'normal', points: 'places', answerers: 'equipe', swaps: 2, showKind: true };

export const formatFor = (format) => (format === 'tournant' ? 'tournant' : 'fixe');
/** Manches : assez pour que chacun ait deviné `laps` fois. size : joueurs de la plus grande équipe (1 : chacun pour soi). */
export function roundsFor(format, n, size, laps) { return formatFor(format) === 'fixe' ? Math.max(1, size) * laps : (n % 2 ? n : n - 1) * laps; }

/** Duos de la manche r : chacun joue une fois avec chaque autre joueur, puis on recommence. */
export function pairsFor(order, r) {
  const odd = order.length % 2 === 1;
  const ring = odd ? order : order.slice(0, -1);
  const m = ring.length;
  const alone = ring[r % m];
  const pairs = [];
  for (let k = 1; k <= (m - 1) / 2; k++) pairs.push([ring[(r + k) % m], ring[(r + m - k) % m]]);
  if (!odd) pairs.unshift([alone, order.at(-1)]);
  return { masterId: odd ? alone : null, pairs };
}

export class QuiSuisJeGame extends TableGame {
  static id = 'quisuisje';
  static label = 'Qui suis-je ?';
  static minPlayers = 2;
  static maxPlayers = 14;
  static guests = true;
  static live = ['hints', 'maxSec', 'points', 'answerers', 'swaps', 'showKind'];
  static masterActions = ['answer', 'swap', 'go', 'giveUp', 'undo', 'setCard', 'drawCard', 'pickDone', 'ready'];
  static teamsFor(o) { return o?.format === 'tournant' ? null : { solo: true, prefer: 2, min: 2, max: 5, minSize: 2 }; }

  static getOptionsManifest() { return { defaults: DEFAULTS, decks: listDecks() }; }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      format: formatFor(o.format),
      pace: oneOf(o.pace, ['chrono', 'tour', 'ensemble'], DEFAULTS.pace),
      laps: between(o.laps, 1, 4, 1),
      decks: cleanDecks(o.decks),
      picker: oneOf(o.picker, ['app', 'adverse', 'maitre'], DEFAULTS.picker), // qui choisit les cartes
      maxSec: oneOf(o.maxSec, MAX_SECS, DEFAULTS.maxSec),                      // temps de chaque équipe par manche
      hints: oneOf(o.hints, Object.keys(HINT_PACE), DEFAULTS.hints),
      points: oneOf(o.points, ['places', 'premier'], DEFAULTS.points),
      answerers: oneOf(o.answerers, ['equipe', 'tous'], DEFAULTS.answerers),
      swaps: between(o.swaps, 0, 3, DEFAULTS.swaps),
      showKind: yes(o.showKind, DEFAULTS.showKind),       // « tu es un animal »
      oral: o.oral === true, // mode Réunis : on parle, et la carte s'affiche sur le téléphone du devineur
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    const o = options || {};
    this.options = QuiSuisJeGame.sanitize(o);
    this.mine = customCards(o.custom);
    this.onlyMine = o.customOnly === true && this.mine.length >= 8;
    this._clear();
  }

  _clear() {
    this.fixed = []; this.points = []; this.totals = []; // équipes fixes : membres, points, temps cumulé (ms)
    this.times = new Map();              // temps cumulé de chaque joueur, pour départager
    this.order = []; this.guessed = new Map();
    this.round = 0; this.total = 0;
    this.masterId = null; this.teams = []; this.turn = 0; this.queue = [];
    this.result = null; this.pile = []; this.history = []; this.best = null; this.last = null;
  }

  // ───────── Départ et équipes ─────────
  start() {
    this.resetTable();
    this._clear();
    this.order = this.shuffle(this.here());
    const n = this.order.length;
    if (n < 2) { this.setPhase('GAME_OVER'); return; }
    this.format = formatFor(this.options.format);
    if (this.format === 'tournant' && n < 4) this.format = 'fixe';
    if (this.format === 'fixe') {
      if (this.lineup) this.fixed = Array.from({ length: this.lineup.n }, (_, t) => this.teamIds(t));
      else if (n >= 4 && !this.teamless) { // pas d'équipes choisies : des duos au hasard
        this.fixed = Array.from({ length: Math.floor(n / 2) }, (_, t) => this.order.slice(t * 2, t * 2 + 2));
        if (n % 2) this.fixed.at(-1).push(this.order.at(-1));
      }
      this.points = this.fixed.map(() => 0); this.totals = this.fixed.map(() => 0);
    }
    this.total = roundsFor(this.format, n, this.solo ? 1 : Math.max(...this.fixed.map((m) => m.length)), this.options.laps);
    this._startRound();
  }

  /** Chacun pour soi : tous les autres répondent. */
  get solo() { return this.format === 'fixe' && !this.fixed.length; }

  /** Après un départ : personne ne reste seul dans son équipe. */
  _rebalance() {
    for (const [t, m] of this.fixed.entries()) {
      if (m.length !== 1) continue;
      const big = this.fixed.findIndex((x) => x.length >= 3);
      if (big >= 0) m.push(this.fixed[big].pop());
      else { const to = this.fixed.findIndex((x, i) => i !== t && x.length === 2); if (to >= 0) this.fixed[to].push(m.pop()); }
    }
  }

  // ───────── Cartes ─────────
  _draw() {
    if (!this.pile.length) this.pile = freshOrder(this.room, this.onlyMine ? [] : cardsOf(this.options.decks), this.mine.map((w) => ({ w, icon: '✍️', kind: null })), { spread: true });
    const card = this.pile.shift();
    markSeen(this.room, card.w);
    return card;
  }

  // ───────── Manche ─────────
  _startRound() {
    this.clearAllTimers();
    this.endsAt = null; this.result = null; this.masterId = null; this.last = null;
    let groups;
    if (this.solo) groups = this.order.filter((id) => this.here().includes(id)).map((id, t) => ({ ids: [id], t }));
    else if (this.format === 'fixe') {
      this._rebalance();
      groups = this.fixed.map((ids, t) => ({ ids, t })).filter((g) => g.ids.length >= 2);
    } else {
      const order = this.order.filter((id) => this.here().includes(id));
      if (order.length < 4) return this._over();
      const { masterId, pairs } = pairsFor(order, this.round);
      this.masterId = masterId;
      groups = pairs.map((ids, t) => ({ ids, t }));
    }
    if (groups.length < 2) return this._over();
    this.round += 1;
    this.teams = groups.map(({ ids, t }) => {
      const present = ids.filter((id) => this.here().includes(id));
      const list = present.length ? present : ids;
      // devine celui qui l'a le moins fait
      const guesserId = list.reduce((a, b) => ((this.guessed.get(b) || 0) < (this.guessed.get(a) || 0) ? b : a));
      this.guessed.set(guesserId, (this.guessed.get(guesserId) || 0) + 1);
      return { t, ids: [...ids], guesserId, card: this._draw(), q: 0, swaps: 0, pending: null, log: [], used: 0, since: null, hint: 0, state: 'todo', ms: null };
    });
    // l'équipe qui passe en premier change à chaque manche : passer après, c'est connaître le temps à battre
    const first = (this.round - 1) % this.teams.length;
    this.queue = this.teams.map((_, i) => (first + i) % this.teams.length);
    this.picked = new Set();
    if (this._chooser() === 'app') return this._begin();
    this.until(PREP_MS, () => this._begin());
    return this.setPhase('PREP');
  }

  /** Qui choisit les cartes de cette manche. */
  _chooser() {
    if (this.masterId) return 'maitre';
    if (this.options.picker === 'maitre') return this.gm ? 'maitre' : 'app';
    return this.options.picker === 'adverse' && this.teams.length > 1 ? 'adverse' : 'app';
  }

  _begin() {
    if (!['PREP', 'RESULT', 'GAME_OVER', 'INIT'].includes(this.phase) && this.phase !== 'READY') return;
    this.clearAllTimers(); this.endsAt = null;
    this.turn = this.queue[0];
    if (this.options.pace === 'chrono') { this.setPhase('READY'); return; }
    this.teams.forEach((x, i) => { x.state = 'play'; x.since = this.options.pace === 'ensemble' || i === this.turn ? Date.now() : null; });
    this._arm();
    this.setPhase('PLAY');
  }

  /** Contre la montre : l'équipe dont c'est le tour est prête, son chrono part. */
  _go() {
    const x = this.teams[this.turn];
    x.state = 'play'; x.since = Date.now(); this.last = null;
    this._arm();
    this.setPhase('PLAY');
  }

  // ───────── Chronos : un par équipe ─────────
  clock(x) { return x.used + (x.since === null ? 0 : Date.now() - x.since); }
  _stopClock(x) { x.used = this.clock(x); x.since = null; }
  get maxMs() { return this.options.maxSec * 1000; }
  _hintTimes() { return HINT_PACE[this.options.hints].map((r) => Math.round(r * (this.maxMs || NO_LIMIT_HINTS))); }

  /** Prochain événement parmi les chronos qui tournent : un indice, ou la fin du temps. */
  _arm() {
    this.clearAllTimers();
    const times = this._hintTimes(); let next = Infinity;
    for (const x of this.teams) {
      if (x.since === null) continue;
      const at = [...times.filter((t) => t > this.clock(x)), this.maxMs || Infinity];
      next = Math.min(next, at[0] - this.clock(x));
    }
    if (next < Infinity) this.setTimer(Math.max(20, next + 5), () => this._tick());
  }

  _tick() {
    if (this.phase !== 'PLAY') return;
    const times = this._hintTimes(); const late = [];
    this.teams.forEach((x, i) => {
      if (x.since === null) return;
      const level = times.filter((t) => t <= this.clock(x)).length;
      if (level > x.hint) { x.hint = level; this.room.broadcast('game:event', { type: 'hint', payload: { t: i, level } }); }
      if (this.maxMs && this.clock(x) >= this.maxMs) late.push(i);
    });
    for (const i of late) this._close(i, 'time');
    if (this.phase === 'PLAY') { this._arm(); this.room.emitGameState(); }
  }

  /** Une équipe a fini : trouvé, temps écoulé, abandon. Les autres continuent. */
  _close(i, how) {
    const x = this.teams[i];
    if (!x || x.state !== 'play') return;
    this._stopClock(x);
    if (this.maxMs) x.used = Math.min(x.used, this.maxMs);
    x.state = how === 'found' ? 'found' : 'lost'; x.how = how; x.pending = null;
    x.ms = how === 'found' ? x.used : null;
    this.last = { i, how };
    this.room.broadcast('game:event', { type: 'answer', payload: { t: i, v: how } });
    if (this.options.pace === 'chrono') {
      const next = this.queue[this.queue.indexOf(i) + 1];
      if (next === undefined) return this._result();
      this.clearAllTimers(); this.turn = next;
      return this.setPhase('READY');
    }
    if (!this.teams.some((y) => y.state === 'play')) return this._result();
    if (this.options.pace === 'tour' && this.turn === i) return this._pass();
    this._arm();
    return this.room.emitGameState();
  }

  /** Pendule : la main passe à l'équipe suivante qui cherche encore. */
  _pass() {
    const cur = this.teams[this.turn];
    if (cur.since !== null) this._stopClock(cur);
    for (let k = 1; k <= this.teams.length; k++) {
      const i = (this.turn + k) % this.teams.length;
      if (this.teams[i].state === 'play') { this.turn = i; break; }
    }
    this.teams[this.turn].since = Date.now();
    this._arm();
    this.room.emitGameState();
  }

  /** « Trouvé » touché par erreur : l'équipe reprend où elle en était. */
  _undo() {
    const l = this.last; const x = l && this.teams[l.i];
    if (!x || l.how !== 'found' || !['READY', 'RESULT', 'PLAY'].includes(this.phase)) return undefined;
    if (this.phase === 'PLAY' && this.options.pace === 'chrono') return undefined;
    if (this.phase === 'RESULT') { this._award(-1); this.result = null; this.history.pop(); }
    x.state = 'play'; x.ms = null; x.how = null; x.log.pop(); this.last = null; this.endsAt = null;
    if (this.options.pace === 'chrono') this.turn = l.i;
    if (this.options.pace !== 'tour' || this.phase === 'RESULT' || this.turn === l.i) { this.turn = this.options.pace === 'tour' ? l.i : this.turn; x.since = Date.now(); }
    this._arm();
    return this.setPhase('PLAY');
  }

  /** Meilleur temps de la manche en cours, à battre par les suivants. */
  toBeat() { const l = this.teams.filter((x) => x.state === 'found').map((x) => x.ms); return l.length ? Math.min(...l) : null; }

  // ───────── Réponses ─────────
  /** Équipes dont ce joueur choisit la carte pendant PREP : toutes pour le maître du jeu, celle d'en face sinon. */
  _picks(pid) {
    if (this.phase !== 'PREP') return [];
    const by = this._chooser();
    if (by === 'maitre') return pid === (this.masterId || this.gm) ? this.teams.map((_, i) => i) : [];
    const mine = this.teams.findIndex((x) => x.ids.includes(pid));
    return mine < 0 ? [] : [(mine + 1) % this.teams.length];
  }

  _active(i) { return this.phase === 'PLAY' && this.teams[i]?.since !== null && this.teams[i]?.state === 'play'; }
  _known(pid) { return this.names.has(pid) || pid === this.gm; }

  /** Répondent : son équipe ; tout le monde si on l'a choisi, si on joue chacun pour soi ou si l'équipe n'a pas de téléphone. */
  _answers(team, pid) {
    if (pid === team.guesserId || !this._known(pid)) return false;
    if (this.options.answerers === 'tous') return true;
    const mates = team.ids.filter((id) => id !== team.guesserId && this.here().includes(id) && !this.room.players.get(id)?.guest);
    return mates.length ? mates.includes(pid) : true;
  }

  _answer(pid, payload) {
    const i = Number(payload?.t); const v = payload?.v; const team = this.teams[i];
    if (!team || !this._active(i) || pid === team.guesserId || !this._known(pid)) return undefined;
    if (v === 'found') { // tout le monde a entendu : n'importe qui sauf le devineur peut valider quand on est réunis
      if (!this.options.oral && (payload?.n !== team.q || !(this._answers(team, pid) || pid === this.gm))) return undefined;
      team.q += this.options.oral ? 0 : 1;
      team.log.push({ v, text: team.pending?.text || null });
      return this._close(i, 'found');
    }
    // n évite qu'un double appui compte deux réponses
    if (!['yes', 'no'].includes(v) || payload?.n !== team.q || !(this.options.oral || this._answers(team, pid))) return undefined;
    if (this.options.oral && this.options.pace !== 'tour') return undefined; // on parle, rien à compter
    team.q += 1;
    team.log.push({ v, text: team.pending?.text || null });
    team.pending = null;
    this.room.broadcast('game:event', { type: 'answer', payload: { t: i, v } });
    if (this.options.pace === 'tour' && v === 'no') return this._pass();
    return this.room.emitGameState();
  }

  /** Carte trop dure : on la change, contre dix secondes. */
  _swap(pid, payload) {
    const i = Number(payload?.t); const team = this.teams[i];
    if (!team || !this._active(i) || team.swaps >= this.options.swaps || pid === team.guesserId || !(this.options.oral ? this._known(pid) : this._answers(team, pid))) return undefined;
    team.swaps += 1; team.card = this._draw(); team.pending = null; team.used += SWAP_MS;
    team.log.push({ v: 'swap' });
    this._tick();
    return undefined;
  }

  // ───────── Fin de manche ─────────
  /** Places de la manche : les plus rapides d'abord. Deux équipes : 2 points et 1 point ; pas trouvé : rien. */
  _rank() {
    const n = this.teams.length;
    return this.teams.map((x, i) => {
      const place = x.state === 'found' ? 1 + this.teams.filter((y) => y.state === 'found' && y.ms < x.ms).length : null;
      const pts = place === null ? 0 : this.options.points === 'premier' ? (place === 1 ? 1 : 0) : n - place + 1;
      return { i, place, pts, ms: x.ms, spent: x.used };
    });
  }

  _award(sign) {
    for (const r of this.result.rows) {
      const x = this.teams[r.i];
      if (!this.solo && this.format === 'fixe') { this.points[x.t] += sign * r.pts; this.totals[x.t] += sign * r.spent; }
      for (const id of x.ids) { this.add(id, sign * r.pts); this.times.set(id, (this.times.get(id) || 0) + sign * r.spent); }
    }
  }

  _result(reason = null) {
    this.clearAllTimers();
    for (const x of this.teams) if (x.since !== null) this._stopClock(x);
    this.result = { reason, rows: this._rank().sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || a.spent - b.spent) };
    this._award(1);
    const top = this.result.rows[0];
    if (top.place === 1 && (!this.best || top.ms < this.best.ms)) this.best = { id: this.teams[top.i].guesserId, w: this.teams[top.i].card.w, ms: top.ms };
    this.history.push({ round: this.round, master: this.masterId, winner: top.place === 1 ? this.teams[top.i].ids : null, cards: this.teams.map((x) => ({ by: x.guesserId, w: x.card.w, q: x.q, ms: x.ms })) });
    this.endsAt = Date.now() + RESULT_MS;
    this.setTimer(RESULT_MS, () => this._next());
    this.setPhase('RESULT');
  }

  /** Équipes gagnantes : aux points, puis au temps total. */
  winners() {
    if (this.format !== 'fixe' || this.solo) return [];
    const max = Math.max(0, ...this.points);
    if (!max) return [];
    const top = this.points.map((v, t) => (v === max ? t : -1)).filter((t) => t >= 0);
    const fast = Math.min(...top.map((t) => this.totals[t]));
    return top.filter((t) => this.totals[t] === fast);
  }

  ranking() { return super.ranking().map((r) => ({ ...r, ms: this.times.get(r.id) || 0 })).sort((a, b) => b.score - a.score || a.ms - b.ms); }

  _next() { if (this.round < this.total) return this._startRound(); return this._over(); }
  _over() { this.clearAllTimers(); this.endsAt = null; this.setPhase('GAME_OVER'); }
  teamBoard() { return null; } // le jeu affiche lui-même ses équipes

  // ───────── Arrivées et départs ─────────
  onPlayerJoinedMidGame(id) {
    if (this.phase === 'GAME_OVER') return this.room.emitGameState();
    this.know(id);
    if (!this.order.includes(id)) this.order.push(id);
    if (this.format === 'fixe' && !this.solo && !this.fixed.some((m) => m.includes(id))) {
      const sizes = this.fixed.map((m) => (m.length ? m.length : 99));
      const want = this.teamOf(id); const t = want !== null && this.fixed[want]?.length ? want : sizes.indexOf(Math.min(...sizes));
      this.fixed[t].push(id);
      this.teams.find((x) => x.t === t)?.ids.push(id);
    }
    return this.room.emitGameState();
  }

  onPlayerLeft(id) {
    this.order = this.order.filter((x) => x !== id);
    this.fixed = this.fixed.map((m) => m.filter((x) => x !== id));
    if (this.phase === 'GAME_OVER') return this.room.emitGameState();
    if (this.order.length < 2) return this._over();
    const i = this.teams.findIndex((x) => x.ids.includes(id)); const team = this.teams[i];
    if (this.phase === 'PREP') {
      if (id === this.masterId) return this._begin();
      if (team) { // on refait la manche sans lui
        for (const x of this.teams) this.guessed.set(x.guesserId, this.guessed.get(x.guesserId) - 1);
        this.round -= 1;
        return this._startRound();
      }
    }
    if (team && ['READY', 'PLAY'].includes(this.phase)) {
      team.ids = team.ids.filter((x) => x !== id);
      if (id === team.guesserId && ['todo', 'play'].includes(team.state)) {
        const next = team.ids.find((x) => this.here().includes(x)) || team.ids[0];
        if (!next || (team.ids.length < 2 && !this.solo && this.order.length < 3)) { // plus personne pour cette équipe
          team.how = 'left';
          if (team.state === 'todo') {
            team.state = 'lost';
            this.queue = this.queue.filter((q) => q !== i);
            if (this.phase === 'READY' && this.turn === i) { const nx = this.queue.find((q) => this.teams[q].state === 'todo'); if (nx === undefined) return this._result(); this.turn = nx; }
          } else return this._close(i, 'left');
        } else { team.guesserId = next; team.card = this._draw(); team.pending = null; } // un coéquipier prend sa place
      }
    }
    return this.room.emitGameState();
  }

  /** Qui peut lancer le chrono de l'équipe dont c'est le tour. */
  /** Lancer le chrono : l'équipe qui passe, ou le maître du jeu. Jamais les adversaires. */
  _canGo(pid) { return this.phase === 'READY' && this._known(pid) && (this.teams[this.turn].ids.includes(pid) || pid === this.room.hostId); }

  // ───────── Actions ─────────
  handleAction(pid, type, payload) {
    if (this.common(pid, type)) return undefined;
    const isHost = this.room.canLead(pid);
    const picks = this._picks(pid);
    const picked = picks.includes(Number(payload?.t)) ? this.teams[Number(payload?.t)] : null;
    switch (type) {
      case 'setCard': {
        const w = customCards(payload?.w, { max: 1, len: 40 })[0];
        if (!picked || !w) return undefined;
        picked.card = { w, icon: '✍️', kind: null };
        return this.room.emitGameState();
      }
      case 'drawCard': if (!picked) return undefined; picked.card = this._draw(); return this.room.emitGameState();
      case 'pickDone': { // on commence quand toutes les cartes sont prêtes
        if (!picks.length) return undefined;
        for (const i of picks) this.picked.add(i);
        if (this.teams.every((_, i) => this.picked.has(i))) return this._begin();
        return this.room.emitGameState();
      }
      case 'ready': if (this.phase === 'PREP' && (isHost || pid === this.masterId)) this._begin(); return undefined;
      case 'go': if (this._canGo(pid)) this._go(); return undefined;
      case 'ask': {
        const i = this.teams.findIndex((x) => x.guesserId === pid);
        const text = String(payload?.text || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
        if (!text || !this._active(i) || this.teams[i].pending) return undefined;
        this.teams[i].pending = { text };
        return this.room.emitGameState();
      }
      case 'answer': return this._answer(pid, payload);
      case 'swap': return this._swap(pid, payload);
      case 'giveUp': { // l'équipe donne sa langue au chat
        const i = Number(payload?.t);
        if (this._active(i) && (this.teams[i].ids.includes(pid) || isHost)) this._close(i, 'gaveUp');
        return undefined;
      }
      case 'undo': return isHost || this.teams[this.last?.i]?.ids.includes(pid) || this.options.oral ? this._undo() : undefined;
      case 'skip': // la main d'une équipe qui ne répond plus, ou une équipe absente
        if (!isHost) return undefined;
        if (this.phase === 'PLAY' && this.options.pace === 'tour') { this.teams[this.turn].pending = null; return this._pass(); }
        if (this.phase === 'READY') { this._go(); return this._close(this.turn, 'left'); }
        return undefined;
      case 'stop': if (isHost && this.phase === 'PLAY') { for (const x of this.teams) if (x.since !== null || x.state === 'play') { this._stopClock(x); x.state = 'lost'; x.how = 'stop'; } this._result('stop'); } return undefined;
      case 'next': if (isHost && this.phase === 'RESULT') this._next(); return undefined;
      case 'finish': if (isHost && ['RESULT', 'READY'].includes(this.phase)) this._over(); return undefined;
      default: return undefined;
    }
  }

  // ───────── États ─────────
  getPublicState() {
    const open = this.phase === 'RESULT'; const times = this._hintTimes();
    const live = ['PREP', 'READY', 'PLAY', 'RESULT'].includes(this.phase);
    return {
      phase: this.phase, options: this.options, serverNow: Date.now(), endsAt: this.phase === 'PREP' ? this.endsAt : null,
      format: this.format, solo: this.solo, round: this.round, total: this.total,
      players: this.people(),
      fixed: this.format === 'fixe' && !this.solo ? this.fixed.map((ids, t) => ({ ids, points: this.points[t], ms: this.totals[t] })) : null,
      masterId: this.masterId || (this.phase === 'PREP' && this._chooser() === 'maitre' ? this.gm : null),
      gm: this.gm ? { id: this.gm } : null,
      chooser: this.phase === 'PREP' ? this._chooser() : null, picked: this.phase === 'PREP' ? [...(this.picked || [])] : [],
      turn: this.options.pace === 'ensemble' || !['READY', 'PLAY'].includes(this.phase) ? null : this.turn,
      queue: this.queue, toBeat: live ? this.toBeat() : null, maxMs: this.maxMs || null,
      last: ['READY', 'RESULT', 'PLAY'].includes(this.phase) ? this.last : null,
      teams: live ? this.teams.map((x) => {
        const c = this.clock(x);
        const nextHint = x.since === null ? null : times.find((t) => t > c);
        return {
          t: x.t, ids: x.ids, guesserId: x.guesserId, q: x.q, state: x.state, how: x.how || null, ms: x.ms, used: x.used, since: x.since,
          nextHint: nextHint ?? null, swapsLeft: Math.max(0, this.options.swaps - x.swaps), pending: x.pending,
          kind: this.phase === 'PREP' || !this.options.showKind ? null : x.card.kind || null,
          mask: x.state === 'play' ? maskOf(x.card.w, x.hint) : null, log: x.log.slice(-40), card: open || ['found', 'lost'].includes(x.state) ? x.card : null,
        };
      }) : [],
      result: open ? this.result : null,
      winners: this.phase === 'GAME_OVER' ? this.winners() : null, best: this.best,
      ranking: this.ranking(),
    };
  }

  _cardsFor(hidden) { return this.teams.map((x, i) => (i === hidden ? null : x.card)); }

  getPrivateStateFor(pid) {
    if (!['PREP', 'READY', 'PLAY'].includes(this.phase)) return {};
    const master = pid === this.masterId;
    if (this.phase === 'PREP') { const picks = this._picks(pid); return { master, picks, cards: picks.length ? this.teams.map((x, i) => (picks.includes(i) ? x.card : null)) : null }; }
    const mine = this.teams.findIndex((x) => x.guesserId === pid);
    return {
      master,
      guess: mine >= 0 ? mine : null, canGo: this._canGo(pid),
      answer: this.teams.map((x, i) => (this._answers(x, pid) ? i : -1)).filter((i) => i >= 0),
      cards: this._cardsFor(mine),
      forehead: mine >= 0 && this.options.oral && this.teams[mine].state === 'play' ? this.teams[mine].card : null,
    };
  }

  /** Le maître du jeu qui anime voit toutes les cartes, et peut valider. */
  getMasterState() {
    if (this.phase === 'PREP') { const picks = this._picks(this.gm); return { picks, cards: this._cardsFor(-1) }; }
    if (!['READY', 'PLAY'].includes(this.phase)) return {};
    return { guess: null, canGo: this.phase === 'READY', answer: this.teams.map((_, i) => i), cards: this._cardsFor(-1) };
  }
}
