import { TableGame } from '../kit/TableGame.js';

/**
 * Dés menteurs : chacun cache ses dés et annonce « il y a au moins N dés de valeur F sur la table ».
 * On surenchérit, ou on crie « Menteur ! » (ou « Pile ! » si on pense que l'annonce est exacte).
 * Les 1 sont des jokers. Celui qui se trompe perd un dé ; le dernier qui a des dés gagne.
 * BID → REVEAL → BID … → GAME_OVER
 */
const TURN_SECS = [0, 30, 45, 60];
const REVEAL_MS = 14_000;
const DEFAULTS = { dice: 0, turnSec: 45, wild: true, exact: true };

/** Nombre minimum pour annoncer la valeur `face` après l'annonce `last`. */
export function minCount(last, face, wild) {
  if (!last) return 1;
  if (!wild) return face > last.face ? last.count : last.count + 1;
  if (face === 1) return last.face === 1 ? last.count + 1 : Math.ceil(last.count / 2);
  if (last.face === 1) return last.count * 2 + 1;
  return face > last.face ? last.count : last.count + 1;
}

export const countFace = (all, face, wild) => all.filter((d) => d === face || (wild && face !== 1 && d === 1)).length;

/** À beaucoup, 5 dés chacun font durer la partie une demi-heure. */
export const autoDice = (n) => (n <= 3 ? 5 : n <= 5 ? 4 : 3);

export class DesGame extends TableGame {
  static id = 'des';
  static label = 'Dés menteurs';
  static minPlayers = 2;
  static maxPlayers = 8;

  static getOptionsManifest() { return { defaults: DEFAULTS, turnSecs: TURN_SECS, maxPlayers: 8 }; }

  constructor(room, options = {}) {
    super(room, options);
    const o = { ...DEFAULTS, ...(options || {}) };
    this.options = {
      dice: parseInt(o.dice, 10) ? Math.max(2, Math.min(6, parseInt(o.dice, 10))) : 0, // 0 : selon le nombre de joueurs
      turnSec: TURN_SECS.includes(Number(o.turnSec)) ? Number(o.turnSec) : 45,
      wild: o.wild !== false,
      exact: o.exact !== false,
    };
    this._clear();
  }

  _clear() { this.order = []; this.count = new Map(); this.dice = new Map(); this.turnId = null; this.bid = null; this.bids = []; this.result = null; this.out = []; this.round = 0; this.endsAt = null; }

  start() {
    this.resetTable();
    this._clear();
    this.order = this.shuffle(this.here()).slice(0, DesGame.maxPlayers);
    for (const id of [...this.names.keys()]) if (!this.order.includes(id)) { this.names.delete(id); this.scores.delete(id); }
    this.startDice = this.options.dice || autoDice(this.order.length);
    for (const id of this.order) this.count.set(id, this.startDice);
    this._roll(this.order[0]);
  }

  alive() { return this.order.filter((id) => this.count.get(id) > 0); }
  total() { return this.alive().reduce((n, id) => n + this.count.get(id), 0); }

  _after(id) {
    const i = this.order.indexOf(id);
    for (let k = 1; k <= this.order.length; k++) { const n = this.order[(i + k) % this.order.length]; if (this.count.get(n) > 0) return n; }
    return null;
  }

  _roll(first) {
    this.round += 1;
    this.bid = null; this.bids = []; this.result = null;
    this.dice = new Map(this.alive().map((id) => [id, Array.from({ length: this.count.get(id) }, () => 1 + Math.floor(Math.random() * 6)).sort((a, b) => a - b)]));
    this.turnId = this.count.get(first) > 0 ? first : this._after(first);
    this._arm();
    this.setPhase('BID');
  }

  _arm() {
    this.clearAllTimers();
    this.endsAt = null;
    // joueur absent : on ne bloque pas la table, même sans limite de temps
    const away = this.room.players.get(this.turnId)?.connected === false;
    const sec = away ? 8 : this.options.turnSec;
    if (sec) this.until(sec * 1000, () => this._auto());
  }

  /** Temps écoulé : petite surenchère si elle est raisonnable, sinon « Menteur ! ». */
  _auto() {
    if (this.phase !== 'BID') return;
    if (!this.bid) return this._bid(this.turnId, 1, 2);
    if (this.bid.count + 1 > Math.ceil(this.total() / 3)) return this._call(this.turnId, false);
    return this._bid(this.turnId, this.bid.count + 1, this.bid.face);
  }

  _bid(pid, count, face) {
    this.bid = { id: pid, count, face };
    this.bids.push(this.bid);
    this.turnId = this._after(pid);
    this._arm();
    this.room.emitGameState();
  }

  _call(pid, exact) {
    this.clearAllTimers();
    this.endsAt = null;
    const all = [...this.dice.values()].flat();
    const real = countFace(all, this.bid.face, this.options.wild);
    let loser; let gain = null;
    if (exact) {
      if (real === this.bid.count) { loser = null; if (this.count.get(pid) < this.startDice) { gain = pid; } } else loser = pid;
    } else loser = real >= this.bid.count ? pid : this.bid.id;
    if (loser) this.count.set(loser, this.count.get(loser) - 1);
    if (gain) this.count.set(gain, this.count.get(gain) + 1);
    const eliminated = !!loser && this.count.get(loser) === 0;
    if (eliminated) this.out.push(loser);
    this.result = { callerId: pid, exact, bid: this.bid, real, loserId: loser, gainId: gain, eliminated };
    this.room.broadcast('game:event', { type: 'dice', payload: { ok: loser !== pid } });
    const next = loser || pid;
    this.until(REVEAL_MS, () => this._resume(next));
    this.nextFirst = next;
    this.setPhase('REVEAL');
  }

  _resume(first) {
    if (this.phase !== 'REVEAL') return;
    if (this.alive().length <= 1) return this._over();
    this._roll(first);
  }

  _over() { this.clearAllTimers(); this.endsAt = null; this.turnId = null; this.setPhase('GAME_OVER'); }

  onPlayerJoinedMidGame() { this.room.emitGameState(); } // spectateur jusqu'à la prochaine partie

  onPlayerReconnected() { if (this.phase === 'BID') this._arm(); this.room.emitGameState(); }

  onPlayerLeft(id) {
    if (!(this.count.get(id) > 0) || this.phase === 'GAME_OVER') return this.room.emitGameState();
    this.count.set(id, 0);
    this.out.push(id);
    if (this.alive().length <= 1) return this._over();
    if (this.phase === 'BID') return this._roll(this._after(id)); // ses dés comptaient : on relance tout
    this.room.emitGameState();
  }

  handleAction(pid, type, payload) {
    if (this.common(pid, type)) return;
    if (this.phase === 'BID' && pid === this.turnId) {
      if (type === 'bid') {
        const count = parseInt(payload?.count, 10); const face = parseInt(payload?.face, 10);
        if (!(face >= 1 && face <= 6) || !(count >= 1 && count <= this.total())) return;
        if (!this.bid && face === 1 && this.options.wild) return this.say(pid, 'On ne commence pas par les 1 : ce sont des jokers.');
        if (count < minCount(this.bid, face, this.options.wild)) return this.say(pid, 'Il faut annoncer plus que l\'annonce précédente.');
        return this._bid(pid, count, face);
      }
      if (type === 'liar' && this.bid) return this._call(pid, false);
      if (type === 'exact' && this.bid && this.options.exact) return this._call(pid, true);
    }
    if (type === 'next' && this.phase === 'REVEAL' && (this.isHost(pid) || pid === this.nextFirst)) return this._resume(this.nextFirst);
    if (type === 'skip' && this.isHost(pid) && this.phase === 'BID') return this._auto();
  }

  /** Du vainqueur au premier éliminé. */
  places() { return [...this.alive().sort((a, b) => this.count.get(b) - this.count.get(a)), ...[...this.out].reverse()]; }

  getPublicState() {
    const show = this.phase === 'REVEAL';
    return {
      phase: this.phase, options: this.options, serverNow: Date.now(), endsAt: this.endsAt, round: this.round,
      players: this.order.map((id) => ({ ...this.person(id), here: this.room.players.get(id)?.connected ?? false, dice: this.count.get(id) || 0, shown: show ? this.dice.get(id) || [] : null })),
      turnId: this.phase === 'BID' ? this.turnId : null,
      total: this.phase === 'REVEAL' ? [...this.dice.values()].flat().length : this.total(),
      bid: this.bid, bids: this.bids.slice(-6),
      mins: this.phase === 'BID' ? [1, 2, 3, 4, 5, 6].map((f) => minCount(this.bid, f, this.options.wild)) : null,
      result: show ? this.result : null,
      nextFirst: show ? this.nextFirst : null,
      ranking: this.phase === 'GAME_OVER' ? this.places().map((id) => this.person(id)) : null,
    };
  }

  getPrivateStateFor(pid) { return { seated: this.order.includes(pid), dice: this.phase === 'GAME_OVER' ? [] : this.dice.get(pid) || [] }; }
}
