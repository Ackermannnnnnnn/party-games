import { BaseGame } from '../../core/BaseGame.js';
import { customCards } from '../kit/TableGame.js';
import { freshOrder, markSeen } from '../kit/fresh.js';
import { cardsFor, cleanCategories, listCategories } from './words.js';

/**
 * Mimes et mots : des équipes, un paquet de cartes, trois manches.
 *   1. on décrit avec des phrases   2. un seul mot   3. on mime, sans parler
 * De nouvelles cartes à chaque manche, ou les mêmes si l'hôte le choisit (`same`).
 *
 * TEAMS → READY (le joueur prend son téléphone) → TURN (chrono) → READY … → ROUND_END → READY … → GAME_OVER
 * La carte n'est visible que de celui qui fait deviner et des équipes adverses (qui surveillent),
 * jamais de ses coéquipiers ni de l'écran de télé.
 */
const MODES = {
  decrire: { id: 'decrire', label: 'Décrire', icon: '🗣️', rule: 'Fais deviner avec des phrases, sans dire le mot ni un mot de la même famille.' },
  mot: { id: 'mot', label: 'Un seul mot', icon: '☝️', rule: 'Un seul mot par carte. Pas de geste.' },
  mime: { id: 'mime', label: 'Mimer', icon: '🤐', rule: 'Mime sans parler et sans faire de bruit.' },
};
const TURN_SECS = [30, 45, 60, 90];
const DECKS = [20, 30, 40, 50];
const COLORS = ['rouge', 'bleu', 'vert', 'jaune'];
const DEFAULTS = { teams: 2, turnSec: 45, cards: 30, modes: ['decrire', 'mot', 'mime'], same: false, categories: [] };

/** Cartes par manche : moins que demandé plutôt que de répéter un mot, sans descendre sous 10. */
export function cardsPerRound(cards, pool, rounds, same) { return Math.min(cards, pool, same ? cards : Math.max(10, Math.floor(pool / rounds))); }

export class MimesGame extends BaseGame {
  static id = 'mimes';
  static label = 'Mimes et mots';
  static minPlayers = 4;
  static maxPlayers = 20;

  static getOptionsManifest() {
    return { defaults: DEFAULTS, turnSecs: TURN_SECS, decks: DECKS, modes: Object.values(MODES), categories: listCategories() };
  }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    const modes = Object.keys(MODES).filter((m) => Array.isArray(o.modes) && o.modes.includes(m));
    return {
      teams: Math.max(2, Math.min(4, parseInt(o.teams, 10) || 2)),
      turnSec: TURN_SECS.includes(Number(o.turnSec)) ? Number(o.turnSec) : 45,
      cards: DECKS.includes(Number(o.cards)) ? Number(o.cards) : 30,
      modes: modes.length ? modes : DEFAULTS.modes,
      same: o.same === true,
      categories: cleanCategories(o.categories),
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = MimesGame.sanitize(options);
    this.mine = customCards(options?.custom);
    this.onlyMine = options?.customOnly === true && this.mine.length >= 10;
    this.team = new Map();       // playerId → n° d'équipe
    this._reset();
  }

  _reset() {
    this.decks = []; this.pile = []; // une liste de cartes par manche
    this.reserve = [];           // cartes neuves, pour remplacer celles qui ont été passées
    this.roundIdx = 0;
    this.turnTeam = 0;
    this.nextIn = [];            // par équipe : rang du prochain joueur
    this.actorId = null;
    this.card = null; this.cardNo = 0;
    this.endsAt = null;
    this.won = [];               // cartes trouvées pendant le tour
    this.scores = [];            // [équipe][manche]
    this.lastTurn = null;
  }

  // ───────── Équipes ─────────
  _members(t) { return this.playerIds.filter((id) => this.team.get(id) === t); }
  _teamCount() { return Math.min(this.options.teams, Math.max(2, Math.floor(this.playerIds.length / 2))); }
  _ready() { return Array.from({ length: this.teamsN }, (_, t) => this._members(t).length).every((n) => n >= 2); }

  start() {
    this.clearAllTimers();
    this._reset();
    this.teamsN = this._teamCount();
    this._shuffleTeams();
    this.setPhase('TEAMS');
  }

  _shuffleTeams() { this.shuffle(this.playerIds).forEach((id, i) => this.team.set(id, i % this.teamsN)); }

  _smallestTeam() {
    let best = 0;
    for (let t = 1; t < this.teamsN; t++) if (this._members(t).length < this._members(best).length) best = t;
    return best;
  }

  // ───────── Déroulement ─────────
  _begin() {
    // les cartes écrites par l'hôte passent en premier, puis le paquet est complété
    const own = this.mine.map((w) => ({ w, c: 'perso', icon: '✍️' }));
    const order = freshOrder(this.room, this.onlyMine ? [] : cardsFor(this.options.categories), own);
    const { modes, cards, same } = this.options;
    const per = cardsPerRound(cards, order.length, modes.length, same);
    const picked = this.shuffle(order.slice(0, same ? per : per * modes.length));
    this.reserve = same ? [] : order.slice(per * modes.length);
    // trop peu de cartes pour toutes les manches : on repart du début du paquet
    this.decks = modes.map((_, r) => (same ? picked : Array.from({ length: per }, (_, k) => picked[(r * per + k) % picked.length])));
    this.scores = Array.from({ length: this.teamsN }, () => this.options.modes.map(() => 0));
    this.nextIn = Array(this.teamsN).fill(0);
    this.roundIdx = 0;
    this.turnTeam = Math.floor(Math.random() * this.teamsN);
    this.pile = this.shuffle(this.decks[0]);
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
    this.card = null; this.endsAt = null;
    if (!this._members(this.turnTeam).length) this._advanceTeam();
    const m = this._members(this.turnTeam);
    if (!m.length) return this._over();
    const here = m.filter((id) => this.room.players.get(id)?.connected !== false);
    const list = here.length ? here : m;
    this.actorId = list[this.nextIn[this.turnTeam] % list.length];
    this.setPhase('READY');
  }

  _go() {
    this.nextIn[this.turnTeam] += 1;
    this.won = [];
    this._draw();
    this.endsAt = Date.now() + this.options.turnSec * 1000;
    this.setTimer(this.options.turnSec * 1000, () => this._endTurn());
    this.setPhase('TURN');
  }

  _draw() { this.card = this.pile.shift() || null; this.cardNo += 1; if (this.card) markSeen(this.room, this.card.w); }

  _found() {
    this.won.push(this.card);
    this.scores[this.turnTeam][this.roundIdx] += 1;
    this._draw();
    if (!this.card) return this._endTurn();
    this.room.emitGameState();
  }

  /** Carte vue mais pas trouvée : l'autre équipe la connaît déjà, on la remplace par une neuve. */
  _instead(card) { return this.reserve.shift() || card; }

  /** Carte passée ou faute. */
  _back(fault) {
    this.pile.push(this._instead(this.card));
    this._draw();
    if (fault) this.room.broadcast('game:event', { type: 'fault' });
    this.room.emitGameState();
  }

  _endTurn() {
    this.clearAllTimers();
    if (this.card) { this.pile.push(this._instead(this.card)); this.pile = this.shuffle(this.pile); this.card = null; }
    this.endsAt = null;
    this.lastTurn = { team: this.turnTeam, actorId: this.actorId, words: this.won.map((c) => c.w) };
    this._advanceTeam();
    if (this.pile.length) return this._toReady();
    this.actorId = null;
    if (this.roundIdx + 1 >= this.options.modes.length) return this._over();
    this.setPhase('ROUND_END');
  }

  _nextRound() {
    this.roundIdx += 1;
    this.pile = this.shuffle(this.decks[this.roundIdx]);
    this._toReady();
  }

  _over() {
    this.clearAllTimers();
    this.card = null; this.endsAt = null; this.actorId = null;
    this.setPhase('GAME_OVER');
  }

  totals() { return this.scores.map((s) => s.reduce((a, b) => a + b, 0)); }
  winningTeams() { const t = this.totals(); const max = Math.max(...t, 0); return max ? t.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0) : []; }

  // ───────── Arrivées / départs ─────────
  onPlayerJoinedMidGame(id) { this.team.set(id, this._smallestTeam()); this.room.emitGameState(); }

  onPlayerLeft(id) {
    this.team.delete(id);
    if (['READY', 'TURN'].includes(this.phase)) {
      const alive = Array.from({ length: this.teamsN }, (_, t) => this._members(t).length).filter((n) => n >= 1).length;
      if (alive < 2) return this._over();
      if (id === this.actorId) return this.phase === 'TURN' ? this._endTurn() : this._toReady();
    }
    this.room.emitGameState();
  }

  // ───────── Actions ─────────
  handleAction(pid, type, payload) {
    const isHost = pid === this.room.hostId;
    const isActor = pid === this.actorId;
    switch (type) {
      case 'joinTeam': {
        const t = parseInt(payload?.team, 10);
        if (this.phase !== 'TEAMS' || !(t >= 0 && t < this.teamsN)) return undefined;
        this.team.set(pid, t);
        return this.room.emitGameState();
      }
      case 'shuffle': if (isHost && this.phase === 'TEAMS') { this._shuffleTeams(); this.room.emitGameState(); } return undefined;
      case 'begin':
        if (!isHost || this.phase !== 'TEAMS') return undefined;
        if (!this._ready()) return this.room.emitToPlayer(pid, 'error', { code: 'TEAMS', message: 'Il faut au moins deux joueurs par équipe.' });
        return this._begin();
      case 'go': if (this.phase === 'READY' && isActor) this._go(); return undefined;
      // cardNo évite qu'un double appui valide deux cartes
      case 'found': if (this.phase === 'TURN' && isActor && payload?.no === this.cardNo) this._found(); return undefined;
      case 'pass': if (this.phase === 'TURN' && isActor && payload?.no === this.cardNo) this._back(false); return undefined;
      case 'fault': if (this.phase === 'TURN' && this.team.get(pid) !== this.turnTeam && payload?.no === this.cardNo) this._back(true); return undefined;
      case 'skip':
        if (!isHost) return undefined;
        if (this.phase === 'READY') { this.nextIn[this.turnTeam] += 1; this._advanceTeam(); return this._toReady(); }
        if (this.phase === 'TURN') return this._endTurn();
        return undefined;
      case 'next': if (isHost && this.phase === 'ROUND_END') this._nextRound(); return undefined;
      case 'restart': if (isHost && this.phase === 'GAME_OVER') this.start(); return undefined;
      case 'endGame': if (!isHost) return undefined; this.cleanup(); return this.room.endGame({ game: 'mimes' });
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
      players: this.playerIds.map((id) => { const p = this.room.players.get(id); return { id, pseudo: p.pseudo, avatar: p.avatar, connected: p.connected, team: this.team.get(id) ?? null }; }),
      teams: Array.from({ length: this.teamsN }, (_, t) => ({ color: COLORS[t], rounds: this.scores[t] || [], total: (this.scores[t] || []).reduce((a, b) => a + b, 0) })),
      ready: this._ready(),
      turnTeam: this.turnTeam,
      actorId: this.actorId,
      endsAt: this.endsAt,
      left: this.pile.length + (this.card ? 1 : 0),
      total: this.decks[this.roundIdx]?.length || 0,
      found: this.phase === 'TURN' ? this.won.map((c) => c.w) : [],
      cardNo: this.cardNo,
      lastTurn: this.lastTurn,
      winners: this.phase === 'GAME_OVER' ? this.winningTeams() : null,
    };
  }

  getPrivateStateFor(pid) {
    const team = this.team.get(pid) ?? null;
    const sees = this.phase === 'TURN' && (pid === this.actorId || (team !== null && team !== this.turnTeam));
    return { team, card: sees ? this.card : null };
  }
}
