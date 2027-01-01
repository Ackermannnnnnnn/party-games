import { TableGame } from '../kit/TableGame.js';
import { oneOf, yes } from '../kit/settings.js';

/**
 * Dés menteurs : chacun cache ses dés et annonce « il y a au moins N dés de valeur F sur la table ».
 * On surenchérit, ou on crie « Menteur ! » (ou « Pile ! » si on pense que l'annonce est exacte).
 * Les 1 sont des jokers. Celui qui se trompe perd un dé ; le dernier qui a des dés gagne.
 * Les éliminés parient à chaque manche sur celui qui va perdre un dé : deux bons paris, et ils reviennent (réglable).
 * BID → REVEAL → BID … → GAME_OVER
 */
const TURN_SECS = [0, 20, 30, 45, 60, 90];
const REVEAL_MS = 20_000; // les dés se comptent un par un avant le verdict
const BACK_AT = 2;          // bons paris pour revenir avec un dé, une seule fois
const FINAL = 3;            // à trois, c'est la finale : plus personne ne revient
const DEFAULTS = { dice: 0, turnSec: 45, wild: true, exact: true, loss: 'un', gain: 'reprend', memory: true, ghosts: 'reviennent' };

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
export const autoDice = (n) => (n <= 3 ? 5 : n <= 5 ? 4 : n <= 8 ? 3 : 2);

export class DesGame extends TableGame {
  static id = 'des';
  static label = 'Dés menteurs';
  static minPlayers = 2;
  static maxPlayers = 12;
  static teams = { solo: true };
  static teamUnit = 'dés';
  static live = ['turnSec', 'exact', 'loss', 'gain', 'memory', 'ghosts'];

  static getOptionsManifest() { return { defaults: DEFAULTS, turnSecs: TURN_SECS, maxPlayers: DesGame.maxPlayers }; }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      dice: parseInt(o.dice, 10) ? Math.max(2, Math.min(6, parseInt(o.dice, 10))) : 0, // 0 : selon le nombre de joueurs
      turnSec: oneOf(o.turnSec, TURN_SECS, DEFAULTS.turnSec),
      wild: yes(o.wild, DEFAULTS.wild),
      exact: yes(o.exact, DEFAULTS.exact),
      loss: oneOf(o.loss, ['un', 'ecart'], DEFAULTS.loss),        // celui qui se trompe perd un dé, ou autant que l'écart
      gain: oneOf(o.gain, ['reprend', 'autres'], DEFAULTS.gain),  // « Pile ! » juste : on reprend un dé, ou tous les autres en perdent un
      memory: yes(o.memory, DEFAULTS.memory),                     // les annonces précédentes restent affichées
      ghosts: oneOf(o.ghosts, ['parient', 'reviennent', 'regardent'], DEFAULTS.ghosts), // ce que font les éliminés
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = DesGame.sanitize(options);
    this._clear();
  }

  _clear() { this.order = []; this.count = new Map(); this.dice = new Map(); this.turnId = null; this.bid = null; this.bids = []; this.result = null; this.out = []; this.round = 0; this.endsAt = null; this.bets = new Map(); this.hits = new Map(); this.backs = new Set(); this.stats = new Map(); }

  start() {
    this.resetTable();
    this._clear();
    this.order = this.seating(this.here()).slice(0, DesGame.maxPlayers);
    for (const id of [...this.names.keys()]) if (!this.order.includes(id)) { this.names.delete(id); this.scores.delete(id); }
    this.startDice = this.options.dice || autoDice(this.order.length);
    for (const id of this.order) this.count.set(id, this.startDice);
    this._roll(this.order[0]);
  }

  alive() { return this.order.filter((id) => this.count.get(id) > 0); }
  total() { return this.alive().reduce((n, id) => n + this.count.get(id), 0); }

  _after(id) {
    if (this.lineup) return this.nextFoe(id, this.alive());
    const i = this.order.indexOf(id);
    for (let k = 1; k <= this.order.length; k++) { const n = this.order[(i + k) % this.order.length]; if (this.count.get(n) > 0) return n; }
    return null;
  }

  _roll(first) {
    this.round += 1;
    this.bid = null; this.bids = []; this.result = null; this.bets = new Map();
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

  /** Un éliminé, encore là, qui peut parier sur la manche. */
  isGhost(id) { return this.options.ghosts !== 'regardent' && this.order.includes(id) && !this.count.get(id) && this.alive().length > 1; }

  /** Revenir en finale volerait la victoire à ceux qui ont tenu jusque-là. */
  _backOpen() { return this.options.ghosts === 'reviennent' && this.alive().length > FINAL && !this.oneSideLeft(this.alive()); }

  _stat(id, k) { const x = this.stats.get(id) || { lies: 0, caught: 0, exact: 0 }; x[k] += 1; this.stats.set(id, x); }

  _call(pid, exact) {
    this.clearAllTimers();
    this.endsAt = null;
    const all = [...this.dice.values()].flat();
    const real = countFace(all, this.bid.face, this.options.wild);
    let loser = null; let gain = null; let others = [];
    if (exact && real === this.bid.count) {
      if (this.options.gain === 'autres') others = this.alive().filter((id) => id !== pid && !this.sameTeam(id, pid));
      else if (this.count.get(pid) < this.startDice) gain = pid;
    } else loser = exact || real >= this.bid.count ? pid : this.bid.id;
    // l'écart entre l'annonce et la réalité coûte plus cher si l'hôte l'a voulu
    const lost = loser && this.options.loss === 'ecart' ? Math.max(1, Math.min(this.count.get(loser), Math.abs(real - this.bid.count))) : 1;
    // pour les titres de la fin : mensonges passés sans se faire prendre, menteurs attrapés, « Pile ! » réussis
    for (const b of this.bids.slice(0, -1)) if (countFace(all, b.face, this.options.wild) < b.count) this._stat(b.id, 'lies');
    if (exact && !loser) this._stat(pid, 'exact'); else if (!exact && loser === this.bid.id) this._stat(pid, 'caught');
    const losers = loser ? [loser] : others;
    const right = [...this.bets].filter(([id, x]) => this.isGhost(id) && losers.includes(x)).map(([id]) => id);
    for (const id of losers) {
      this.count.set(id, this.count.get(id) - (loser ? lost : 1));
      if (this.count.get(id) === 0) this.out.push(id);
    }
    if (gain) this.count.set(gain, this.count.get(gain) + 1);
    const eliminated = !!loser && this.count.get(loser) === 0;
    for (const id of right) this.hits.set(id, (this.hits.get(id) || 0) + 1);
    const back = this._backOpen() ? right.filter((id) => this.hits.get(id) >= BACK_AT && !this.backs.has(id)) : [];
    for (const id of back) { this.backs.add(id); this.count.set(id, 1); this.out = this.out.filter((x) => x !== id); }
    this.result = { callerId: pid, exact, bid: this.bid, real, loserId: loser, lost, gainId: gain, othersLose: others.length > 0, eliminated, right, back };
    this.room.broadcast('game:event', { type: 'dice', payload: { ok: loser !== pid } });
    const next = loser || pid;
    this.until(REVEAL_MS, () => this._resume(next));
    this.nextFirst = next;
    this.setPhase('REVEAL');
  }

  _resume(first) {
    if (this.phase !== 'REVEAL') return;
    if (this.oneSideLeft(this.alive())) return this._over();
    this._roll(first);
  }

  _over() { this.clearAllTimers(); this.endsAt = null; this.turnId = null; this.setPhase('GAME_OVER'); }

  teamBoard() { return this.lineup ? this.survivalBoard((id) => this.count.get(id) || 0, this.out) : null; }

  onPlayerJoinedMidGame() { this.room.emitGameState(); } // spectateur jusqu'à la prochaine partie

  onPlayerReconnected() { if (this.phase === 'BID') this._arm(); this.room.emitGameState(); }

  onPlayerLeft(id) {
    if (!(this.count.get(id) > 0) || this.phase === 'GAME_OVER') return this.room.emitGameState();
    this.count.set(id, 0);
    this.out.push(id);
    if (this.oneSideLeft(this.alive())) return this._over();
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
    if (type === 'bet' && this.phase === 'BID' && this.isGhost(pid)) {
      if (!this.alive().includes(payload?.id)) return undefined;
      this.bets.set(pid, payload.id);
      return this.room.emitGameState();
    }
    if (type === 'next' && this.phase === 'REVEAL' && (this.isHost(pid) || pid === this.nextFirst)) return this._resume(this.nextFirst);
    if (type === 'skip' && this.isHost(pid) && this.phase === 'BID') return this._auto();
  }

  /** Du vainqueur au premier éliminé. */
  places() { return [...this.alive().sort((a, b) => this.count.get(b) - this.count.get(a)), ...[...this.out].reverse()]; }

  /** Les titres de la fin. */
  _awards() {
    const best = (val) => { const list = this.order.map((id) => ({ id, n: val(id) || 0 })); const n = Math.max(0, ...list.map((x) => x.n)); return n ? { ids: list.filter((x) => x.n === n).map((x) => x.id), n } : null; };
    return { liar: best((id) => this.stats.get(id)?.lies), hunter: best((id) => this.stats.get(id)?.caught), exact: best((id) => this.stats.get(id)?.exact), ghost: best((id) => this.hits.get(id)) };
  }

  /** Le maître du jeu sait si l'annonce tient. */
  getMasterState() {
    if (this.phase !== 'BID' || !this.bid) return {};
    const n = countFace([...this.dice.values()].flat(), this.bid.face, this.options.wild);
    return { gmInfo: [{ label: 'En vrai', text: `${n} dé${n > 1 ? 's' : ''} de valeur ${this.bid.face}. L'annonce est ${n >= this.bid.count ? 'vraie' : 'fausse'}.` }] };
  }

  getPublicState() {
    const show = this.phase === 'REVEAL';
    return {
      phase: this.phase, options: this.options, serverNow: Date.now(), endsAt: this.endsAt, round: this.round,
      players: this.order.map((id) => ({ ...this.person(id), here: this.room.players.get(id)?.connected ?? false, dice: this.count.get(id) || 0, shown: show ? this.dice.get(id) || [] : null })),
      turnId: this.phase === 'BID' ? this.turnId : null,
      total: this.phase === 'REVEAL' ? [...this.dice.values()].flat().length : this.total(),
      bid: this.bid, bids: this.options.memory ? this.bids.slice(-6) : [],
      mins: this.phase === 'BID' ? [1, 2, 3, 4, 5, 6].map((f) => minCount(this.bid, f, this.options.wild)) : null,
      result: show ? this.result : null,
      nextFirst: show ? this.nextFirst : null,
      average: this.phase === 'BID' ? Math.round(this.total() / (this.options.wild ? 3 : 6)) : null, // de chaque valeur, en moyenne
      backAt: BACK_AT,
      ranking: this.phase === 'GAME_OVER' ? this.places().map((id) => this.person(id)) : null,
      awards: this.phase === 'GAME_OVER' ? this._awards() : null,
    };
  }

  getPrivateStateFor(pid) {
    return { seated: this.order.includes(pid), dice: this.phase === 'GAME_OVER' ? [] : this.dice.get(pid) || [], ghost: this.isGhost(pid) ? { bet: this.bets.get(pid) || null, hits: this.hits.get(pid) || 0, canBack: this._backOpen() && !this.backs.has(pid) } : null };
  }
}
