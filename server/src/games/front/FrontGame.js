import { BaseGame } from '../../core/BaseGame.js';
import { customCards } from '../kit/TableGame.js';
import { cardsFor, cleanCategories, listCategories } from '../mimes/words.js';
import { freshOrder, markSeen } from '../kit/fresh.js';

/**
 * Sur le front : un joueur tient son téléphone sur le front, les autres lui font deviner le mot affiché.
 * Il penche le téléphone vers le bas (trouvé) ou vers le haut (passer) ; les autres peuvent aussi valider
 * depuis leur téléphone. READY → TURN → RECAP → READY … → GAME_OVER
 */
const TURN_SECS = [45, 60, 90, 120];
const LEAD_MS = 3500; // le temps de poser le téléphone sur le front
const RECAP_MS = 20_000;
const DEFAULTS = { turnSec: 60, laps: 1, categories: [] };

export class FrontGame extends BaseGame {
  static id = 'front';
  static label = 'Sur le front';
  static minPlayers = 2;
  static maxPlayers = 20;
  static guests = true;
  static inPerson = true;

  static getOptionsManifest() { return { defaults: DEFAULTS, turnSecs: TURN_SECS, categories: listCategories() }; }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      turnSec: TURN_SECS.includes(Number(o.turnSec)) ? Number(o.turnSec) : 60,
      laps: Math.max(1, Math.min(3, parseInt(o.laps, 10) || 1)),
      categories: cleanCategories(o.categories),
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = FrontGame.sanitize(options);
    this.mine = customCards(options?.custom);
    this.onlyMine = options?.customOnly === true && this.mine.length >= 10;
    this._reset();
  }

  _reset() {
    this.queue = []; this.names = new Map(); this.scores = new Map();
    this.pile = []; this.holderId = null; this.card = null; this.cardNo = 0;
    this.startsAt = null; this.endsAt = null; this.list = [];
    this.screenId = null; // téléphone posé sur le front (prêté si le joueur n'en a pas)
  }

  /** Son téléphone, ou celui qu'on lui prête s'il n'en a pas (ou s'il est en veille). */
  starters() {
    const usable = (id) => { const p = this.room.players.get(id); return !!p && !p.guest && p.connected !== false; };
    return usable(this.holderId) ? [this.holderId] : this.playerIds.filter(usable);
  }

  start() {
    this.clearAllTimers();
    this._reset();
    const ids = this.shuffle(this.playerIds.filter((id) => this.room.players.get(id)?.connected));
    for (const id of ids) this._know(id);
    for (let l = 0; l < this.options.laps; l++) this.queue.push(...ids);
    this._refill();
    this._next();
  }

  _know(id) {
    const p = this.room.players.get(id);
    if (!p) return;
    this.names.set(id, { pseudo: p.pseudo, avatar: p.avatar });
    if (!this.scores.has(id)) this.scores.set(id, 0);
  }

  _refill() {
    const own = this.mine.map((w) => ({ w, c: 'perso', icon: '✍️' }));
    this.pile = freshOrder(this.room, this.onlyMine ? [] : cardsFor(this.options.categories), own, { spread: true });
  }

  _next() {
    this.clearAllTimers();
    this.card = null; this.startsAt = null; this.endsAt = null;
    this.holderId = this.queue.shift() || null;
    if (!this.holderId || this.playerIds.length < 2) { this.holderId = null; return this.setPhase('GAME_OVER'); }
    this.list = [];
    this.setPhase('READY');
  }

  _draw() { if (!this.pile.length) this._refill(); this.card = this.pile.shift(); this.cardNo += 1; markSeen(this.room, this.card.w); }

  _go(pid) {
    this.screenId = pid;
    this._draw();
    this.startsAt = Date.now() + LEAD_MS;
    this.endsAt = this.startsAt + this.options.turnSec * 1000;
    this.setTimer(this.endsAt - Date.now(), () => this._endTurn());
    this.setPhase('TURN');
  }

  _mark(ok) {
    this.list.push({ w: this.card.w, ok });
    if (ok) this.scores.set(this.holderId, this.scores.get(this.holderId) + 1);
    this.room.broadcast('game:event', { type: 'card', payload: { ok } });
    this._draw();
    this.room.emitGameState();
  }

  _endTurn() {
    this.clearAllTimers();
    if (this.card) this.list.push({ w: this.card.w, ok: null });
    this.card = null; this.screenId = null;
    this.endsAt = Date.now() + RECAP_MS;
    this.setTimer(RECAP_MS, () => this._next());
    this.setPhase('RECAP');
  }

  onPlayerJoinedMidGame(id) {
    if (this.phase !== 'GAME_OVER') { this._know(id); this.queue.push(id); }
    this.room.emitGameState();
  }

  onPlayerLeft(id) {
    this.queue = this.queue.filter((x) => x !== id);
    if (id === this.holderId && this.phase !== 'GAME_OVER') return this._next();
    this.room.emitGameState();
  }

  handleAction(pid, type, payload) {
    const isHost = this.room.canLead(pid);
    switch (type) {
      case 'go': if (this.phase === 'READY' && this.starters().includes(pid)) this._go(pid); return undefined;
      case 'mark':
        if (this.phase !== 'TURN' || payload?.no !== this.cardNo || Date.now() < this.startsAt) return undefined;
        return this._mark(!!payload?.ok);
      case 'fix': { // carte mal comptée : on corrige pendant le récap
        const e = this.phase === 'RECAP' && this.list[payload?.i];
        if (!e || e.ok === null || (pid === this.holderId && !this.room.together)) return undefined;
        e.ok = !e.ok;
        this.scores.set(this.holderId, this.scores.get(this.holderId) + (e.ok ? 1 : -1));
        return this.room.emitGameState();
      }
      case 'next': if (this.phase === 'RECAP' && (isHost || pid === this.holderId)) this._next(); return undefined;
      case 'skip': if (isHost && this.phase === 'READY') this._next(); else if (isHost && this.phase === 'TURN') this._endTurn(); return undefined;
      case 'restart': if (isHost && this.phase === 'GAME_OVER') this.start(); return undefined;
      case 'endGame': if (!isHost) return undefined; this.cleanup(); return this.room.endGame({ game: 'front' });
      default: return undefined;
    }
  }

  ranking() {
    return [...this.scores].map(([id, score]) => ({ id, ...this.names.get(id), score })).sort((a, b) => b.score - a.score);
  }

  getPublicState() {
    return {
      phase: this.phase,
      options: this.options,
      serverNow: Date.now(),
      holderId: this.holderId,
      nextId: this.queue[0] || null,
      screenId: this.screenId, starters: this.phase === 'READY' ? this.starters() : [],
      turnsLeft: this.queue.length,
      startsAt: this.startsAt,
      endsAt: this.endsAt,
      cardNo: this.cardNo,
      done: this.phase === 'TURN' || this.phase === 'RECAP' ? this.list : [],
      players: [...this.names].map(([id, n]) => ({ id, ...n })),
      ranking: this.ranking(),
    };
  }

  // Le mot est affiché sur le téléphone posé sur le front (celui qui devine ne le voit pas) et chez les autres
  getPrivateStateFor() { return { card: this.phase === 'TURN' ? this.card : null }; }
}
