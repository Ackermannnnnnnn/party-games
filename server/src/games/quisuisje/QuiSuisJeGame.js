import { TableGame, customCards } from '../kit/TableGame.js';
import { DEFAULT_DECKS, cardsOf, cleanDecks, listDecks, maskOf } from './cards.js';
import { freshOrder, markSeen } from '../kit/fresh.js';
import { between, oneOf, yes } from '../kit/settings.js';

/**
 * Qui suis-je ? en équipes : dans chaque duo, l'un a une carte sur le front et pose les questions,
 * l'autre ne répond que par oui ou non. Le premier qui trouve sa carte fait gagner la manche.
 *
 * Formats :
 *   fixe      les mêmes équipes de deux toute la partie (nombre impair : une équipe de trois, on y devine à tour de rôle)
 *   tournant  les duos changent à chaque manche, chacun marque pour soi ; nombre impair : un joueur différent
 *             est maître du jeu à chaque manche, il choisit les cartes des duos
 *
 * Réunis (`oral`) : on parle, le téléphone ne sert qu'à montrer les cartes. Pas de tour à valider, pas de chrono qui
 * coupe la parole : on n'appuie qu'une fois, quand quelqu'un a trouvé. Des indices tombent régulièrement pour que
 * chaque manche finisse par quelqu'un qui trouve.
 *
 * TEAMS (fixe) → PREP (maître du jeu) → PLAY → RESULT → … → GAME_OVER
 * La carte d'un devineur n'est jamais dans l'état public ; il ne la reçoit que réunis, pour l'afficher sur son front.
 */
const TURN_SECS = [0, 30, 45, 60, 90, 120];
const PREP_MS = 75_000;
const RESULT_MS = 120_000;
// première lettre, forme du mot, une lettre sur deux (part de la durée d'une manche normale)
const HINT_PACE = { aucun: [], lent: [120_000, 200_000, 280_000], normal: [75_000, 135_000, 195_000], rapide: [40_000, 80_000, 120_000] };
const MAX_SECS = [0, 180, 270, 420]; // 0 : jusqu'à ce que quelqu'un trouve
const DEFAULTS = { format: 'auto', laps: 1, pace: 'tour', again: true, turnSec: 45, decks: DEFAULT_DECKS, picker: 'app', hints: 'normal', maxSec: 270, swaps: 2, showKind: true };

/** Au départ, tout le monde joue tout le temps : à 5, 2 contre 3. */
export function formatFor(format) { return format === 'tournant' ? 'tournant' : 'fixe'; }
export function roundsFor(format, n, laps) { return formatFor(format) === 'fixe' ? 2 + 2 * laps : (n % 2 ? n : n - 1) * laps; }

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
  static minPlayers = 4;
  static maxPlayers = 14;
  static guests = true;
  static live = ['pace', 'again', 'turnSec', 'hints', 'maxSec', 'swaps', 'showKind'];

  static getOptionsManifest() { return { defaults: DEFAULTS, turnSecs: TURN_SECS, decks: listDecks() }; }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      format: ['fixe', 'tournant'].includes(o.format) ? o.format : 'auto',
      laps: between(o.laps, 1, 4, 1),
      pace: o.pace === 'ensemble' ? 'ensemble' : 'tour',
      again: o.again !== false,
      turnSec: TURN_SECS.includes(Number(o.turnSec)) ? Number(o.turnSec) : 45,
      decks: cleanDecks(o.decks),
      picker: o.picker === 'adverse' ? 'adverse' : 'app', // qui choisit les cartes : le jeu, ou l'équipe d'en face
      hints: oneOf(o.hints, Object.keys(HINT_PACE), DEFAULTS.hints),
      maxSec: oneOf(o.maxSec, MAX_SECS, DEFAULTS.maxSec),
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
    this.fixed = []; this.points = [];   // format fixe : membres et points de chaque équipe
    this.order = []; this.guessed = new Map();
    this.round = 0; this.total = 0; this.tied = null;
    this.masterId = null; this.teams = []; this.turn = 0;
    this.endsAt = null; this.result = null; this.pile = []; this.history = [];
    this.hint = 0; this.nextHintAt = null; this.startedAt = null;
  }

  // ───────── Départ et équipes ─────────
  start() {
    this.resetTable();
    this._clear();
    this.order = this.shuffle(this.here());
    const n = this.order.length;
    if (n < 4) { this.setPhase('GAME_OVER'); return; }
    this.format = formatFor(this.options.format);
    this.total = roundsFor(this.format, n, this.options.laps);
    if (this.format === 'tournant') return this._startRound();
    this._deal();
    this.setPhase('TEAMS');
  }

  _deal() {
    const ids = this.shuffle(this.here());
    const count = Math.floor(ids.length / 2);
    this.fixed = Array.from({ length: count }, (_, t) => ids.slice(t * 2, t * 2 + 2));
    if (ids.length % 2) this.fixed[count - 1].push(ids.at(-1));
    this.points = Array(count).fill(0);
  }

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
    this.endsAt = null; this.result = null; this.masterId = null;
    let groups;
    if (this.format === 'fixe') {
      this._rebalance();
      groups = this.fixed.map((ids, t) => ({ ids, t })).filter((g) => g.ids.length >= 2 && (!this.tied || this.tied.includes(g.t)));
      if (groups.length < 2 && this.tied) { this.tied = null; return this._over(); }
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
      return { t, ids: [...ids], guesserId, card: this._draw(), q: 0, swaps: 0, pending: null, log: [] };
    });
    this.picked = new Set(); // équipes dont la carte a été choisie par en face
    if (!this.masterId && this.options.picker !== 'adverse') return this._play();
    this.until(PREP_MS, () => this._play());
    this.setPhase('PREP');
  }

  _play() {
    if (this.phase === 'PLAY') return;
    this.clearAllTimers(); this.endsAt = null;
    this.turn = (this.round - 1) % this.teams.length;
    this.hint = 0; this.startedAt = Date.now(); this.nextHintAt = null;
    if (this.options.oral) this._hints(); else this._clock();
    this.setPhase('PLAY');
  }

  /** Réunis : les indices tombent tout seuls ; au bout du temps, on montre les cartes et on passe à la suite. */
  _hints() {
    const max = this.options.maxSec * 1000;
    const times = HINT_PACE[this.options.hints].filter((ms) => !max || ms < max - 15_000);
    this.nextHintAt = times.length ? this.startedAt + times[0] : null;
    if (!times.length && max) this.endsAt = this.startedAt + max;
    times.forEach((ms, k) => this.setTimer(ms, () => {
      this.hint = k + 1; this.nextHintAt = k + 1 < times.length ? this.startedAt + times[k + 1] : null;
      if (!this.nextHintAt && max) this.endsAt = this.startedAt + max;
      this.room.broadcast('game:event', { type: 'hint', payload: { level: this.hint } });
      this.room.emitGameState();
    }));
    if (max) this.setTimer(max, () => this._end(null, 'time'));
  }

  _clock() {
    if (this.options.pace !== 'tour' || !this.options.turnSec) return;
    this.until(this.options.turnSec * 1000, () => {
      const team = this.teams[this.turn];
      team.pending = null; team.log.push({ v: 'time' });
      this.room.broadcast('game:event', { type: 'answer', payload: { t: this.turn, v: 'time' } });
      this._pass();
    });
  }

  /** La main passe à l'équipe suivante. */
  _pass() {
    this.turn = (this.turn + 1) % this.teams.length;
    this._clock();
    this.room.emitGameState();
  }

  /** À distance, changer de carte fait perdre la main : une fois suffit. */
  get maxSwaps() { return this.options.oral ? this.options.swaps : Math.min(1, this.options.swaps); }

  /** Équipes dont ce joueur choisit la carte pendant PREP : toutes pour le maître du jeu, celles d'en face sinon. */
  _picks(pid) {
    if (this.phase !== 'PREP') return [];
    if (this.masterId) return pid === this.masterId ? this.teams.map((_, i) => i) : [];
    const mine = this.teams.findIndex((x) => x.ids.includes(pid));
    // chacun choisit pour l'équipe suivante : à deux équipes, c'est celle d'en face
    return mine < 0 ? [] : [(mine + 1) % this.teams.length];
  }

  _active(i) { return this.phase === 'PLAY' && !!this.teams[i] && (this.options.oral || this.options.pace === 'ensemble' || i === this.turn); }

  /** Répondent : les coéquipiers du devineur ; s'ils n'ont pas de téléphone sous la main, les autres joueurs. */
  _answers(team, pid) {
    if (pid === team.guesserId || !this.names.has(pid)) return false;
    const mates = team.ids.filter((id) => id !== team.guesserId && this.here().includes(id) && !this.room.players.get(id)?.guest);
    return mates.length ? mates.includes(pid) : true;
  }

  _answer(pid, payload) {
    const i = Number(payload?.t); const v = payload?.v; const team = this.teams[i];
    if (this.options.oral) { // tout le monde a entendu : n'importe qui sauf le devineur peut valider
      if (this.phase !== 'PLAY' || !team || v !== 'found' || pid === team.guesserId || !this.names.has(pid)) return undefined;
      team.log.push({ v });
      this.room.broadcast('game:event', { type: 'answer', payload: { t: i, v } });
      return this._end(i);
    }
    // n évite qu'un double appui compte deux réponses
    if (!this._active(i) || !['yes', 'no', 'found'].includes(v) || payload?.n !== team.q || !this._answers(team, pid)) return undefined;
    team.q += 1;
    team.log.push({ v, text: team.pending?.text || null });
    team.pending = null;
    this.room.broadcast('game:event', { type: 'answer', payload: { t: i, v } });
    if (v === 'found') return this._end(i);
    if (this.options.pace === 'tour' && (v === 'no' || !this.options.again)) return this._pass();
    this._clock();
    return this.room.emitGameState();
  }

  /** Carte trop dure : on la change une fois par manche, et on perd la main (deux fois quand on est réunis). */
  _swap(pid, payload) {
    const i = Number(payload?.t); const team = this.teams[i];
    if (!this._active(i) || team.swaps >= this.maxSwaps || pid === team.guesserId || !(this.options.oral ? this.names.has(pid) : this._answers(team, pid))) return undefined;
    team.swaps += 1; team.card = this._draw(); team.pending = null;
    team.log.push({ v: 'swap' });
    return this.options.pace === 'tour' && !this.options.oral ? this._pass() : this.room.emitGameState();
  }

  _end(i, reason = null) {
    this.clearAllTimers();
    const team = i === null ? null : this.teams[i];
    if (team) {
      if (this.format === 'fixe') this.points[team.t] += 1;
      for (const id of team.ids) this.add(id, 1);
    }
    this.history.push({ round: this.round, master: this.masterId, winner: team ? team.ids : null, cards: this.teams.map((x) => ({ by: x.guesserId, w: x.card.w, q: x.q })) });
    this.result = { winner: i, reason, sec: Math.round((Date.now() - this.startedAt) / 1000) };
    this.nextHintAt = null;
    this.until(RESULT_MS, () => this._next());
    this.setPhase('RESULT');
  }

  winners() {
    if (this.format !== 'fixe') return [];
    const max = Math.max(0, ...this.points);
    return max ? this.points.map((v, t) => (v === max ? t : -1)).filter((t) => t >= 0) : [];
  }

  _next() {
    if (this.round < this.total) return this._startRound();
    // égalité en tête : jusqu'à deux manches décisives entre les équipes concernées
    const top = this.winners();
    if (top.length > 1 && this.round < this.total + 2) { this.tied = top; return this._startRound(); }
    this._over();
  }

  _over() { this.clearAllTimers(); this.endsAt = null; this.setPhase('GAME_OVER'); }

  // ───────── Arrivées et départs ─────────
  onPlayerJoinedMidGame(id) {
    if (this.phase === 'GAME_OVER') return this.room.emitGameState();
    this.know(id);
    this.order.push(id);
    if (this.phase === 'TEAMS') this._deal();
    else if (this.format === 'fixe') {
      const sizes = this.fixed.map((m) => (m.length ? m.length : 99));
      const t = sizes.indexOf(Math.min(...sizes));
      this.fixed[t].push(id);
      this.teams.find((x) => x.t === t)?.ids.push(id);
    }
    return this.room.emitGameState();
  }

  onPlayerLeft(id) {
    this.order = this.order.filter((x) => x !== id);
    this.fixed = this.fixed.map((m) => m.filter((x) => x !== id));
    if (this.phase === 'GAME_OVER') return this.room.emitGameState();
    if (this.phase === 'TEAMS') { if (this.here().length < 4) return this._over(); this._deal(); return this.room.emitGameState(); }
    const team = this.teams.find((x) => x.ids.includes(id));
    if (this.phase === 'PREP') {
      if (id === this.masterId) return this._play();
      if (team) { // on refait les duos sans lui
        for (const x of this.teams) this.guessed.set(x.guesserId, this.guessed.get(x.guesserId) - 1);
        this.round -= 1;
        return this._startRound();
      }
    }
    if (this.phase === 'PLAY' && team) {
      team.ids = team.ids.filter((x) => x !== id);
      if (team.ids.length < 2) return this._end(null, 'left');
      if (id === team.guesserId) { team.guesserId = team.ids[0]; team.card = this._draw(); team.pending = null; } // un coéquipier prend sa place
    }
    return this.room.emitGameState();
  }

  // ───────── Actions ─────────
  handleAction(pid, type, payload) {
    if (this.common(pid, type)) return undefined;
    const isHost = this.room.canLead(pid);
    const isMaster = this.phase === 'PREP' && pid === this.masterId;
    const picks = this._picks(pid);
    switch (type) {
      case 'swapWith': { // échanger sa place avec un joueur d'une autre équipe
        if (this.phase !== 'TEAMS') return undefined;
        if (isHost && this.room.players.get(payload?.with)?.guest) pid = payload.with; // on place un joueur sans téléphone
        const a = this.fixed.findIndex((m) => m.includes(pid)); const b = this.fixed.findIndex((m) => m.includes(payload?.id));
        if (a < 0 || b < 0 || a === b) return undefined;
        this.fixed[a][this.fixed[a].indexOf(pid)] = payload.id;
        this.fixed[b][this.fixed[b].indexOf(payload.id)] = pid;
        return this.room.emitGameState();
      }
      case 'shuffle': if (isHost && this.phase === 'TEAMS') { this._deal(); this.room.emitGameState(); } return undefined;
      case 'begin': if (isHost && this.phase === 'TEAMS') this._startRound(); return undefined;
      case 'setCard': {
        const team = picks.includes(Number(payload?.t)) && this.teams[Number(payload?.t)];
        const w = customCards(payload?.w, { max: 1, len: 40 })[0];
        if (!team || !w) return undefined;
        team.card = { w, icon: '✍️', kind: null };
        return this.room.emitGameState();
      }
      case 'drawCard': {
        const team = picks.includes(Number(payload?.t)) && this.teams[Number(payload?.t)];
        if (!team) return undefined;
        team.card = this._draw();
        return this.room.emitGameState();
      }
      case 'pickDone': { // l'équipe d'en face a choisi : on commence quand toutes les cartes sont prêtes
        if (this.masterId || !picks.length) return undefined;
        for (const i of picks) this.picked.add(i);
        if (this.teams.every((_, i) => this.picked.has(i))) return this._play();
        return this.room.emitGameState();
      }
      case 'ready': if (isMaster || (isHost && this.phase === 'PREP')) this._play(); return undefined;
      case 'ask': {
        const i = this.teams.findIndex((x) => x.guesserId === pid);
        const text = String(payload?.text || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
        if (!text || !this._active(i) || this.teams[i].pending) return undefined;
        this.teams[i].pending = { text };
        this._clock();
        return this.room.emitGameState();
      }
      case 'answer': return this._answer(pid, payload);
      case 'swap': return this._swap(pid, payload);
      case 'skip': // l'hôte passe la main d'une équipe qui ne répond plus
        if (!isHost || this.phase !== 'PLAY' || this.options.pace !== 'tour' || this.options.oral) return undefined;
        this.teams[this.turn].pending = null;
        return this._pass();
      case 'stop': if (isHost && this.phase === 'PLAY') this._end(null, 'stop'); return undefined;
      case 'next': if (isHost && this.phase === 'RESULT') this._next(); return undefined;
      case 'finish': if (isHost && this.phase === 'RESULT') this._over(); return undefined;
      default: return undefined;
    }
  }

  // ───────── États ─────────
  getPublicState() {
    const open = this.phase === 'RESULT';
    return {
      phase: this.phase, options: this.options, serverNow: Date.now(), endsAt: this.endsAt,
      format: this.format, round: this.round, total: this.total, decisive: this.round > this.total,
      players: this.people(),
      fixed: this.format === 'fixe' ? this.fixed.map((ids, t) => ({ ids, points: this.points[t] })) : null,
      masterId: this.masterId, picked: this.phase === 'PREP' ? [...(this.picked || [])] : [],
      turn: this.options.pace === 'tour' && !this.options.oral ? this.turn : null,
      startedAt: this.startedAt, nextHintAt: this.phase === 'PLAY' ? this.nextHintAt : null, hint: this.hint,
      teams: ['PREP', 'PLAY', 'RESULT'].includes(this.phase) ? this.teams.map((x) => ({
        t: x.t, ids: x.ids, guesserId: x.guesserId, q: x.q, swapsLeft: Math.max(0, this.maxSwaps - x.swaps), pending: x.pending,
        kind: this.phase === 'PREP' || !this.options.showKind ? null : x.card.kind || null, mask: this.phase === 'PLAY' ? maskOf(x.card.w, this.hint) : null, log: x.log.slice(-40), card: open ? x.card : null,
      })) : [],
      result: open ? this.result : null,
      winners: this.phase === 'GAME_OVER' ? this.winners() : null,
      ranking: this.ranking(),
    };
  }

  getPrivateStateFor(pid) {
    if (!['PREP', 'PLAY'].includes(this.phase)) return {};
    const master = pid === this.masterId;
    if (this.phase === 'PREP') { const picks = this._picks(pid); return { master, picks, cards: picks.length ? this.teams.map((x, i) => (picks.includes(i) ? x.card : null)) : null }; }
    const mine = this.teams.findIndex((x) => x.guesserId === pid);
    return {
      master,
      guess: mine >= 0 ? mine : null,
      answer: this.teams.map((x, i) => (this._answers(x, pid) ? i : -1)).filter((i) => i >= 0),
      cards: this.teams.map((x, i) => (i === mine ? null : x.card)),
      forehead: mine >= 0 && this.options.oral ? this.teams[mine].card : null,
    };
  }
}
