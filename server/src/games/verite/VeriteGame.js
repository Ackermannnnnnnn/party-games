import { BaseGame } from '../../core/BaseGame.js';
import { customCards } from '../kit/TableGame.js';
import { LEVELS, PROMPTS } from './prompts.js';
import { freshOrder, markSeen } from '../kit/fresh.js';
import { oneOf, yes } from '../kit/settings.js';

/**
 * Action ou vérité : SPIN (qui ?) → CHOOSE (action ou vérité) → PROMPT → SPIN … → GAME_OVER
 * Vérité 1 point, action 2 points, refus 0 point : on peut toujours refuser.
 */
const TURNS = [10, 20, 30, 50, 0]; // 0 : jusqu'à ce qu'on arrête
const CHOICES = ['libre', 'hasard', 'verite', 'action'];
const SWAPS = [0, 1, 3];
const SPIN_MS = 3200;
const DEFAULTS = { level: 'amis', order: 'random', turns: 20, choice: 'libre', swaps: 1, refusal: 0, spin: true };
const POINTS = { verite: 1, action: 2 };

export class VeriteGame extends BaseGame {
  static id = 'verite';
  static label = 'Action ou vérité';
  static minPlayers = 2;
  static maxPlayers = 20;
  static guests = true;
  static live = ['level', 'order', 'turns', 'choice', 'swaps', 'refusal', 'spin'];

  static getOptionsManifest() { return { defaults: DEFAULTS, levels: LEVELS, turns: TURNS }; }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      level: PROMPTS[o.level] ? o.level : DEFAULTS.level,
      order: o.order === 'turn' ? 'turn' : 'random',
      turns: oneOf(o.turns, TURNS, DEFAULTS.turns),
      choice: oneOf(o.choice, CHOICES, DEFAULTS.choice), // qui décide entre action et vérité
      swaps: oneOf(o.swaps, SWAPS, DEFAULTS.swaps),
      refusal: oneOf(o.refusal, [0, 1, 2], DEFAULTS.refusal), // points perdus quand on refuse
      spin: yes(o.spin, DEFAULTS.spin),
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = VeriteGame.sanitize(options);
    // « A: … » pour une action, « V: … » (ou rien) pour une vérité
    this.mine = { verite: [], action: [] };
    for (const l of customCards(options?.custom, { len: 200 })) {
      const m = /^(a|action|v|v[ée]rit[ée])\s*[:.-]\s*(.+)$/i.exec(l);
      this.mine[m && /^a/i.test(m[1]) ? 'action' : 'verite'].push(m ? m[2] : l);
    }
    this.onlyMine = options?.customOnly === true;
    this._reset();
  }

  _reset() {
    this.stats = new Map(); this.piles = { verite: [], action: [] };
    this.turn = 0; this.playerId = null; this.kind = null; this.prompt = null; this.lastPick = []; this.swaps = 0;
  }

  start() {
    this.clearAllTimers();
    this._reset();
    for (const id of this.playerIds) this._know(id);
    this._spin();
  }

  _know(id) {
    const p = this.room.players.get(id);
    if (p) this.stats.set(id, { verite: 0, action: 0, refus: 0, score: 0, ...this.stats.get(id), pseudo: p.pseudo, avatar: p.avatar });
  }

  _here() { return this.playerIds.filter((id) => this.room.players.get(id)?.connected !== false); }

  /** Durée de la roulette. */
  get spinMs() { return this.options.order === 'turn' || !this.options.spin ? 0 : SPIN_MS; }

  /** Celui qui a le moins joué, au hasard (ou à tour de rôle) : personne n'est oublié. */
  _pick() {
    const ids = this._here().filter((id) => id !== this.playerId);
    if (!ids.length) return this._here()[0] || null;
    if (this.options.order === 'turn') {
      const all = this.playerIds; const i = all.indexOf(this.playerId);
      for (let k = 1; k <= all.length; k++) { const id = all[(i + k + all.length) % all.length]; if (ids.includes(id)) return id; }
    }
    const count = (id) => { const s = this.stats.get(id); return s ? s.verite + s.action + s.refus : 0; };
    const min = Math.min(...ids.map(count));
    return this.pickRandom(ids.filter((id) => count(id) <= min + 1));
  }

  _spin() {
    this.clearAllTimers();
    this.kind = null; this.prompt = null;
    if ((this.options.turns && this.turn >= this.options.turns) || this._here().length < 2) return this._over();
    this.turn += 1;
    this.playerId = this._pick();
    this.setTimer(this.spinMs || 900, () => (this.options.choice === 'libre' ? this.setPhase('CHOOSE') : this._prompt(this.options.choice)));
    this.setPhase('SPIN');
  }

  _prompt(kind) {
    this.kind = kind === 'hasard' ? this.pickRandom(['verite', 'action']) : kind;
    this.swaps = 0;
    this.prompt = this._draw(this.kind);
    this.setPhase('PROMPT');
  }

  _over() { this.clearAllTimers(); this.playerId = null; this.setPhase('GAME_OVER'); }

  /** Les cartes de l'hôte sortent en premier, mêlées à des cartes du jeu. */
  _pile(kind) {
    const cards = (list) => list.map((w) => ({ w }));
    const own = cards(this.mine[kind]);
    return freshOrder(this.room, this.onlyMine && own.length ? [] : cards(PROMPTS[this.options.level][kind]), own, { bag: 'verite', spread: true }).map((c) => c.w);
  }

  _draw(kind) {
    if (!this.piles[kind].length) this.piles[kind] = this._pile(kind);
    const text = this.piles[kind].shift();
    markSeen(this.room, text, 'verite');
    const others = this._here().filter((id) => id !== this.playerId);
    const other = this.stats.get(this.pickRandom(others))?.pseudo || 'ton voisin';
    return text.replaceAll('{x}', other);
  }

  onPlayerJoinedMidGame(id) { this._know(id); this.room.emitGameState(); }

  onPlayerLeft(id) {
    if (this.phase !== 'GAME_OVER' && (this._here().length < 2)) return this._over();
    if (id === this.playerId && this.phase !== 'GAME_OVER') { this.turn -= 1; return this._spin(); }
    this.room.emitGameState();
  }

  handleAction(pid, type, payload) {
    const isHost = this.room.canLead(pid);
    const mine = pid === this.playerId;
    switch (type) {
      case 'choose': {
        if (this.phase !== 'CHOOSE' || !(mine || isHost)) return undefined;
        if (payload?.kind !== 'hasard' && !POINTS[payload?.kind]) return undefined;
        return this._prompt(payload.kind);
      }
      case 'another': // une autre proposition, autant de fois que le réglage le permet
        if (this.phase !== 'PROMPT' || !(mine || isHost) || this.swaps >= this.options.swaps) return undefined;
        this.swaps += 1;
        this.prompt = this._draw(this.kind);
        return this.room.emitGameState();
      case 'done': {
        if (this.phase !== 'PROMPT' || !(mine || isHost)) return undefined;
        const s = this.stats.get(this.playerId);
        if (s) { if (payload?.ok) { s[this.kind] += 1; s.score += POINTS[this.kind]; } else { s.refus += 1; s.score -= this.options.refusal; } }
        return this._spin();
      }
      case 'skip': if (isHost && this.phase === 'CHOOSE') { this.turn -= 1; this._spin(); } return undefined;
      case 'finish': if (isHost && this.phase !== 'GAME_OVER') this._over(); return undefined;
      case 'restart': if (isHost && this.phase === 'GAME_OVER') this.start(); return undefined;
      case 'endGame': if (!isHost) return undefined; this.cleanup(); return this.room.endGame({ game: 'verite' });
      default: return undefined;
    }
  }

  ranking() { return [...this.stats].map(([id, s]) => ({ id, ...s })).sort((a, b) => b.score - a.score); }

  getPublicState() {
    return {
      phase: this.phase,
      options: this.options,
      level: LEVELS.find((l) => l.id === this.options.level),
      turn: this.turn,
      playerId: this.playerId,
      kind: this.kind,
      prompt: this.prompt,
      canSwap: this.swaps < this.options.swaps,
      spinMs: this.spinMs,
      players: this.ranking().map(({ id, pseudo, avatar }) => ({ id, pseudo, avatar })),
      ranking: this.ranking(),
    };
  }

  getPrivateStateFor() { return {}; }
}
