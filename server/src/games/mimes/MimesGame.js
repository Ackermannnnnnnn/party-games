import { BaseGame } from '../../core/BaseGame.js';
import { customCards } from '../kit/TableGame.js';
import { freshOrder, markSeen } from '../kit/fresh.js';
import { KINDS, between, oneOf } from '../kit/settings.js';
import { cardsForMode } from './playable.js';
import { cleanCategories, listCategories } from './words.js';

/**
 * Mimes et mots : des équipes, trois manches (décrire, un seul mot, mimer), plus deux en option (bruitages, statue).
 *
 * Pensé pour se jouer debout, dans le salon :
 *   - celui qui fait deviner regarde le mot et joue, il n'a rien à toucher : ce sont les adversaires, qui voient
 *     la carte sur leur téléphone, qui appuient sur « Trouvé », « Passer » ou « Faute »
 *   - tout le monde joue une fois par manche : la durée est connue d'avance
 *   - on peut se prêter un téléphone : la carte s'affiche sur celui qui a lancé le tour
 *
 * TEAMS → READY → TURN (chrono) → READY … → ROUND_END → READY … → GAME_OVER
 * Réglage `same` : les mêmes cartes reviennent à chaque manche, une manche dure alors jusqu'à la fin du paquet.
 */
const MODES = {
  decrire: { id: 'decrire', label: 'Décrire', icon: '🗣️', rule: 'Fais deviner avec des phrases, sans dire le mot ni un mot de la même famille.' },
  mot: { id: 'mot', label: 'Un seul mot', icon: '☝️', rule: 'Un seul mot par carte. Pas de geste.' },
  mime: { id: 'mime', label: 'Mimer', icon: '🤐', rule: 'Mime sans parler et sans faire de bruit.', slow: true },
  bruit: { id: 'bruit', label: 'Bruitages', icon: '🔊', rule: 'Des bruits et des cris, mais aucun mot et aucun geste.', slow: true },
  statue: { id: 'statue', label: 'Statue', icon: '🗿', rule: 'Une seule pose, sans bouger ni parler. Tu peux en changer deux fois.', slow: true },
};
const TURN_SECS = [30, 45, 60, 90, 120];
const BONUS_SECS = [0, 15, 30];      // mimer prend plus de temps que parler
const PASSES = [-1, 3, 1, 0];        // -1 : autant qu'on veut
const FAULTS = ['rien', 'moins'];    // un mot interdit : la carte est perdue, ou elle coûte un point
const JUDGES = ['adverse', 'joueur', 'maitre'];
const DECKS = [10, 15, 20, 30];
const COLORS = ['rouge', 'bleu', 'vert', 'jaune', 'violet'];
const DEFAULTS = { teams: 2, turnSec: 45, modes: ['decrire', 'mot', 'mime'], same: false, cards: 15, categories: [], laps: 1, bonus: 15, passes: -1, faults: 'rien', judge: 'adverse', kind: 'tout' };

export class MimesGame extends BaseGame {
  static id = 'mimes';
  static label = 'Mimes et mots';
  static minPlayers = 4;
  static maxPlayers = 20;
  static guests = true;
  static inPerson = true;
  static teams = { solo: false, min: 2, max: 5, minSize: 2 };
  static masterActions = ['found', 'pass', 'fault', 'go'];
  static live = ['turnSec', 'bonus', 'passes', 'faults', 'judge'];

  static getOptionsManifest() {
    return { defaults: DEFAULTS, turnSecs: TURN_SECS, decks: DECKS, modes: Object.values(MODES), categories: listCategories() };
  }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    const modes = Object.keys(MODES).filter((m) => Array.isArray(o.modes) && o.modes.includes(m));
    return {
      teams: Math.max(2, Math.min(5, parseInt(o.teams, 10) || 2)),
      turnSec: TURN_SECS.includes(Number(o.turnSec)) ? Number(o.turnSec) : DEFAULTS.turnSec,
      cards: DECKS.includes(Number(o.cards)) ? Number(o.cards) : DEFAULTS.cards,
      modes: modes.length ? modes : DEFAULTS.modes,
      same: o.same === true,
      categories: cleanCategories(o.categories),
      laps: between(o.laps, 1, 3, 1),                 // passages de chacun par manche
      bonus: oneOf(o.bonus, BONUS_SECS, DEFAULTS.bonus),
      passes: oneOf(o.passes, PASSES, DEFAULTS.passes),
      faults: oneOf(o.faults, FAULTS, DEFAULTS.faults),
      judge: oneOf(o.judge, JUDGES, DEFAULTS.judge),   // qui valide : l'équipe d'en face, ou celui qui joue
      kind: oneOf(o.kind, KINDS, DEFAULTS.kind),
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = MimesGame.sanitize(options);
    this.mine = customCards(options?.custom);
    this.onlyMine = options?.customOnly === true && this.mine.length >= 10;
    this.team = new Map();       // playerId → n° d'équipe
    this.names = new Map();
    this._reset();
  }

  _reset() {
    this.deck = []; this.pile = [];
    this.roundIdx = 0;
    this.turnNo = 0; this.turnsTotal = 0; // tours de la manche
    this.turnTeam = 0;
    this.nextIn = [];            // par équipe : rang du prochain joueur
    this.actorId = null; this.screenId = null;
    this.card = null; this.cardNo = 0;
    this.endsAt = null;
    this.scores = [];            // [équipe][manche]
    this.lastTurn = null;        // { team, roundIdx, actorId, list: [{ w, ok }] }
    this.list = [];
  }

  // ───────── Équipes ─────────
  _members(t) { return this.playerIds.filter((id) => this.team.get(id) === t); }
  _teamCount() { return Math.min(this.options.teams, Math.max(2, Math.floor(this.playerIds.length / 2))); }
  _ready() { return Array.from({ length: this.teamsN }, (_, t) => this._members(t).length).every((n) => n >= 2); }
  _here(id) { return this.room.players.get(id)?.connected !== false; }
  /** Son téléphone ne peut pas servir : pas de téléphone, ou en veille. */
  _noPhone(id) { const p = this.room.players.get(id); return !p || p.guest || p.connected === false; }

  start() {
    this.clearAllTimers();
    this._reset();
    if (this.lineup) { // équipes composées avant la partie
      this.teamsN = this.lineup.n;
      this.team = new Map(this.lineup.of);
      if (this._ready()) return this._begin();
    }
    this.teamsN = this._teamCount();
    this._shuffleTeams();
    return this.setPhase('TEAMS');
  }

  teamBoard() { return null; } // le jeu affiche lui-même ses équipes

  _shuffleTeams() { this.shuffle(this.playerIds).forEach((id, i) => this.team.set(id, i % this.teamsN)); }

  _smallestTeam() {
    let best = 0;
    for (let t = 1; t < this.teamsN; t++) if (this._members(t).length < this._members(best).length) best = t;
    return best;
  }

  get mode() { return this.options.modes[this.roundIdx]; }
  get turnMs() { return (this.options.turnSec + (MODES[this.mode]?.slow ? this.options.bonus : 0)) * 1000; }

  // ───────── Déroulement ─────────
  _begin() {
    this.scores = Array.from({ length: this.teamsN }, () => this.options.modes.map(() => 0));
    this.nextIn = Array(this.teamsN).fill(0);
    this.roundIdx = 0;
    this.turnTeam = Math.floor(Math.random() * this.teamsN);
    if (this.options.same) this.deck = this._cards('decrire').slice(0, this.options.cards);
    this._startRound();
  }

  _cards(mode) {
    const own = this.mine.map((w) => ({ w, c: 'perso', icon: '✍️' }));
    // les mêmes cartes servent aussi à mimer : on prend des cartes qui se miment
    const base = this.onlyMine ? [] : cardsForMode(this.options.same ? ['bruit', 'statue', 'mime'].find((m) => this.options.modes.includes(m)) || mode : mode, this.options.categories, this.options.kind);
    return freshOrder(this.room, base, own, { spread: !this.options.same });
  }

  _startRound() {
    this.turnNo = 0;
    // chacun joue une fois par manche ; l'équipe la moins nombreuse fait rejouer quelqu'un
    this.turnsTotal = this.options.same ? 0 : Math.max(...Array.from({ length: this.teamsN }, (_, t) => this._members(t).length)) * this.teamsN * this.options.laps;
    this.pile = this.options.same ? this.shuffle(this.deck) : this._cards(this.mode);
    this._toReady();
  }

  /** Équipe suivante qui a encore du monde. */
  _advanceTeam() {
    for (let k = 1; k <= this.teamsN; k++) {
      const t = (this.turnTeam + k) % this.teamsN;
      if (this._members(t).length) { this.turnTeam = t; return; }
    }
  }

  _toReady() {
    this.clearAllTimers();
    this.card = null; this.endsAt = null; this.screenId = null;
    if (!this._members(this.turnTeam).length) this._advanceTeam();
    const m = this._members(this.turnTeam);
    if (!m.length) return this._over();
    this.actorId = m[this.nextIn[this.turnTeam] % m.length];
    this.setPhase('READY');
  }

  /** Qui peut lancer le tour : celui qui joue, ou, s'il n'a pas de téléphone sous la main, n'importe qui lui prête le sien. */
  starters() { return this._noPhone(this.actorId) ? [...this.playerIds.filter((id) => !this._noPhone(id)), ...(this.gm ? [this.gm] : [])] : [this.actorId]; }

  /** Qui voit la carte et juge : les adversaires, et le téléphone qui affiche la carte. */
  judges() {
    if (this.options.judge === 'joueur') return this.screenId ? [this.screenId] : [this.actorId];
    if (this.options.judge === 'maitre' && this.gm) return [this.gm];
    const out = this.playerIds.filter((id) => this.team.get(id) !== this.turnTeam && !this.room.players.get(id)?.guest);
    if (this.screenId && !out.includes(this.screenId)) out.push(this.screenId);
    if (this.gm && !out.includes(this.gm)) out.push(this.gm);
    return out;
  }

  _go(pid) {
    this.nextIn[this.turnTeam] += 1;
    this.turnNo += 1;
    this.screenId = pid;
    this.list = [];
    this._draw();
    this.endsAt = Date.now() + this.turnMs;
    this.setTimer(this.turnMs, () => this._endTurn());
    this.setPhase('TURN');
  }

  _draw() {
    if (!this.pile.length && !this.options.same) this.pile = this._cards(this.mode);
    this.card = this.pile.shift() || null;
    this.cardNo += 1;
    if (this.card) markSeen(this.room, this.card.w);
  }

  /** Mots encore passables pendant ce tour (null : autant qu'on veut). */
  passesLeft() { return this.options.passes < 0 ? null : Math.max(0, this.options.passes - this.list.filter((c) => !c.ok && !c.fault).length); }

  _mark(ok, fault = false) {
    this.list.push({ w: this.card.w, ok, fault });
    if (ok) this.scores[this.turnTeam][this.roundIdx] += 1;
    else if (fault && this.options.faults === 'moins') this.scores[this.turnTeam][this.roundIdx] -= 1;
    if (!ok && this.options.same) this.pile.push(this.card); // le paquet doit être fini : elle revient plus tard
    this.room.broadcast('game:event', { type: ok ? 'found' : fault ? 'fault' : 'pass' });
    this._draw();
    if (!this.card) return this._endTurn();
    this.room.emitGameState();
  }

  _endTurn() {
    this.clearAllTimers();
    if (this.card) {
      this.list.push({ w: this.card.w, ok: false, last: true });
      if (this.options.same) this.pile = this.shuffle([...this.pile, this.card]);
      this.card = null;
    }
    this.endsAt = null; this.screenId = null;
    this.lastTurn = { team: this.turnTeam, roundIdx: this.roundIdx, actorId: this.actorId, list: this.list };
    this.room.broadcast('game:event', { type: 'stop' });
    this._advanceTeam();
    if (this.options.same ? this.pile.length : this.turnNo < this.turnsTotal) return this._toReady();
    this.actorId = null;
    if (this.roundIdx + 1 >= this.options.modes.length) return this._over();
    this.setPhase('ROUND_END');
  }

  _over() {
    this.clearAllTimers();
    this.card = null; this.endsAt = null; this.actorId = null; this.screenId = null;
    this.setPhase('GAME_OVER');
  }

  totals() { return this.scores.map((s) => s.reduce((a, b) => a + b, 0)); }
  winningTeams() { const t = this.totals(); const max = Math.max(...t, 0); return max ? t.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0) : []; }

  // ───────── Arrivées / départs ─────────
  onPlayerJoinedMidGame(id) { if (!this.team.has(id)) this.team.set(id, this.teamOf(id) ?? this._smallestTeam()); this.room.emitGameState(); }

  onPlayerLeft(id) {
    this.team.delete(id);
    if (['READY', 'TURN'].includes(this.phase)) {
      const alive = Array.from({ length: this.teamsN }, (_, t) => this._members(t).length).filter((n) => n >= 1).length;
      if (alive < 2 || this.playerIds.length < 3) return this._over();
      // une équipe réduite à une personne : quelqu'un de l'équipe la plus nombreuse la rejoint
      for (let t = 0; t < this.teamsN; t++) {
        if (this._members(t).length !== 1) continue;
        const big = [...Array(this.teamsN).keys()].sort((a, b) => this._members(b).length - this._members(a).length)[0];
        const move = this._members(big).filter((x) => x !== this.actorId);
        if (this._members(big).length >= 3 && move.length) this.team.set(move.at(-1), t);
      }
      if (id === this.actorId) return this.phase === 'TURN' ? this._endTurn() : this._toReady();
      if (id === this.screenId) this.screenId = null;
    }
    this.room.emitGameState();
  }

  // ───────── Actions ─────────
  handleAction(pid, type, payload) {
    const lead = this.room.canLead(pid);
    const judge = () => this.phase === 'TURN' && payload?.no === this.cardNo && this.judges().includes(pid); // no : évite les doubles appuis
    switch (type) {
      case 'joinTeam': {
        const t = parseInt(payload?.team, 10); const who = payload?.id && this.room.players.get(payload.id)?.guest ? payload.id : pid;
        if (this.phase !== 'TEAMS' || !(t >= 0 && t < this.teamsN)) return undefined;
        this.team.set(who, t);
        return this.room.emitGameState();
      }
      case 'shuffle': if (lead && this.phase === 'TEAMS') { this._shuffleTeams(); this.room.emitGameState(); } return undefined;
      case 'begin':
        if (!lead || this.phase !== 'TEAMS') return undefined;
        if (!this._ready()) return this.room.emitToPlayer(pid, 'error', { code: 'TEAMS', message: 'Il faut au moins deux joueurs par équipe.' });
        return this._begin();
      case 'go': if (this.phase === 'READY' && this.starters().includes(pid)) this._go(pid); return undefined;
      case 'found': if (judge()) this._mark(true); return undefined;
      case 'pass': if (judge() && this.passesLeft() !== 0) this._mark(false); return undefined;
      case 'fault': if (judge()) this._mark(false, true); return undefined;
      case 'fix': { // carte mal comptée : on corrige après le tour
        const l = this.lastTurn; const e = !['TEAMS', 'TURN'].includes(this.phase) && l?.list[payload?.i];
        if (!e) return undefined;
        const worth = () => (e.ok ? 1 : e.fault && this.options.faults === 'moins' ? -1 : 0);
        const before = worth();
        e.ok = !e.ok;
        this.scores[l.team][l.roundIdx] += worth() - before;
        return this.room.emitGameState();
      }
      case 'skip': // un autre joueur de l'équipe prend la place
        if (!lead) return undefined;
        if (this.phase === 'READY') { this.nextIn[this.turnTeam] += 1; return this._toReady(); }
        if (this.phase === 'TURN') return this._endTurn();
        return undefined;
      case 'next': if (lead && this.phase === 'ROUND_END') { this.roundIdx += 1; this._startRound(); } return undefined;
      case 'finish': if (lead && ['READY', 'ROUND_END'].includes(this.phase)) this._over(); return undefined;
      case 'restart': if (lead && this.phase === 'GAME_OVER') this.start(); return undefined;
      case 'endGame': if (!lead) return undefined; this.cleanup(); return this.room.endGame({ game: 'mimes' });
      default: return undefined;
    }
  }

  // ───────── États ─────────
  getPublicState() {
    return {
      phase: this.phase,
      options: this.options,
      serverNow: Date.now(),
      modes: this.options.modes.map((m) => MODES[m]),
      roundIdx: this.roundIdx,
      turnNo: this.turnNo, turnsTotal: this.turnsTotal, turnMs: this.turnMs,
      players: this.playerIds.map((id) => { const p = this.room.players.get(id); return { id, pseudo: p.pseudo, avatar: p.avatar, connected: p.connected, guest: !!p.guest, team: this.team.get(id) ?? null }; }),
      teams: Array.from({ length: this.teamsN }, (_, t) => ({ color: COLORS[t], rounds: this.scores[t] || [], total: (this.scores[t] || []).reduce((a, b) => a + b, 0) })),
      ready: this._ready(),
      turnTeam: this.turnTeam,
      actorId: this.actorId, screenId: this.screenId,
      starters: this.phase === 'READY' ? this.starters() : [],
      endsAt: this.endsAt,
      left: this.options.same ? this.pile.length + (this.card ? 1 : 0) : null,
      found: this.phase === 'TURN' ? this.list.filter((c) => c.ok).map((c) => c.w) : [],
      cardNo: this.cardNo, passesLeft: this.phase === 'TURN' ? this.passesLeft() : null,
      lastTurn: this.lastTurn,
      winners: this.phase === 'GAME_OVER' ? this.winningTeams() : null,
    };
  }

  getMasterState() { const on = this.phase === 'TURN'; return { team: null, judge: on, card: on ? this.card : null }; }

  getPrivateStateFor(pid) {
    const team = this.team.get(pid) ?? null;
    const judge = this.phase === 'TURN' && team !== null && this.judges().includes(pid);
    return { team, judge, card: judge || (this.phase === 'TURN' && pid === this.actorId) ? this.card : null };
  }
}
