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
const DEFAULTS = { level: 'amis', order: 'random', turns: 20, choice: 'libre', swaps: 1, refusal: 0, spin: true, cheer: true };
const POINTS = { verite: 1, action: 2 };
const FORGOT = 1; // points perdus quand on oublie un gage en cours

const NUM = { cinq: 5, dix: 10, quinze: 15, vingt: 20, trente: 30, une: 1, deux: 2 };
/** « pendant trente secondes », « une minute » : durée écrite sur la carte, pour proposer un chrono. */
export function secondsIn(text) {
  const m = /(\d+|cinq|dix|quinze|vingt|trente|une|deux)\s+(seconde|minute)s?/i.exec(text || '');
  if (!m) return 0;
  const n = Number(m[1]) || NUM[m[1].toLowerCase()] || 0; const s = n * (/^m/i.test(m[2]) ? 60 : 1);
  return s >= 5 && s <= 180 ? s : 0;
}
/** Un gage qui dure : jusqu'à son prochain tour, la fin du tour suivant ou la fin de la partie. */
export const lasting = (text) => (/jusqu'à ton prochain tour/.test(text) ? 'moi' : /jusqu'à la fin du tour suivant/.test(text) ? 'suivant' : /jusqu'à la fin de la partie/.test(text) ? 'partie' : null);

export class VeriteGame extends BaseGame {
  static id = 'verite';
  static label = 'Action ou vérité';
  static minPlayers = 2;
  static maxPlayers = 20;
  static guests = true;
  static masterActions = ['choose', 'another', 'done', 'timer', 'forgot'];
  static live = ['level', 'order', 'turns', 'choice', 'swaps', 'refusal', 'spin', 'cheer'];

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
      cheer: yes(o.cheer, DEFAULTS.cheer), // la moitié des autres applaudit : un point de plus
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
    this.turn = 0; this.playerId = null; this.kind = null; this.prompt = null; this.swaps = 0;
    this.running = []; this.runNo = 0; // gages qui durent encore
    this.sec = 0; this.timerEnds = 0;
    this.cheers = new Set(); this.last = null; // applaudissements, et ce que vient de rapporter la carte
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
    // surprise : parfois quelqu'un repasse avant les autres, tant qu'il reste assez de tours pour que tout le monde joue autant
    const all = this._here(); const min = Math.min(...ids.map(count)); const least = ids.filter((id) => count(id) === min); const again = ids.filter((id) => count(id) === min + 1);
    const owed = all.reduce((s, id) => s + Math.max(0, min + 2 - count(id)), 0) - 1;
    const left = this.total() ? this.total() - this.turn : Infinity;
    return this.pickRandom(again.length && Math.random() < 0.2 && left >= owed ? again : least);
  }

  /** Nombre de tours, arrondi pour que chacun passe autant de fois. 0 : sans fin. */
  total() { const n = Math.max(2, this._here().length); return this.options.turns ? Math.ceil(this.options.turns / n) * n : 0; }

  _spin() {
    this.clearAllTimers();
    this.kind = null; this.prompt = null; this.sec = 0; this.timerEnds = 0; this.cheers.clear();
    if ((this.options.turns && this.turn >= this.total()) || this._here().length < 2) return this._over();
    this.turn += 1;
    this.playerId = this._pick();
    this.running = this.running.filter((r) => !(r.until === 'moi' && r.id === this.playerId) && !(r.until === 'suivant' && this.turn > r.turn + 1));
    this.setTimer(this.spinMs || 900, () => (this.options.choice === 'libre' ? this.setPhase('CHOOSE') : this._prompt(this.options.choice)));
    this.setPhase('SPIN');
  }

  _prompt(kind) {
    this.kind = kind === 'hasard' ? this.pickRandom(['verite', 'action']) : kind;
    this.swaps = 0;
    this._card();
    this.setPhase('PROMPT');
  }

  /** Il faut que la moitié des autres joueurs applaudisse. */
  cheersNeeded() { return Math.max(1, Math.ceil((this._here().filter((id) => id !== this.playerId && !this.room.players.get(id)?.guest).length) / 2)); }

  _card() { this.prompt = this._draw(this.kind); this.sec = this.kind === 'action' ? secondsIn(this.prompt) : 0; this.timerEnds = 0; }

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
    this.running = this.running.filter((r) => r.id !== id); this.cheers.delete(id);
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
        this._card();
        return this.room.emitGameState();
      case 'done': {
        if (this.phase !== 'PROMPT' || !(mine || isHost)) return undefined;
        const s = this.stats.get(this.playerId);
        const bravo = !!payload?.ok && this.options.cheer && this.cheers.size >= this.cheersNeeded(); const pts = payload?.ok ? POINTS[this.kind] + (bravo ? 1 : 0) : -this.options.refusal;
        if (s) { s[payload?.ok ? this.kind : 'refus'] += 1; s.score += pts; if (bravo) s.bravos = (s.bravos || 0) + 1; }
        this.last = { id: this.playerId, ok: !!payload?.ok, pts, bravo };
        if (bravo) this.room.broadcast('game:event', { type: 'bravo' });
        const until = payload?.ok && this.kind === 'action' ? lasting(this.prompt) : null;
        if (until && s) this.running.push({ n: ++this.runNo, id: this.playerId, text: this.prompt, until, turn: this.turn });
        return this._spin();
      }
      case 'cheer': // le public applaudit (ou se ravise)
        if (this.phase !== 'PROMPT' || mine || !this.options.cheer || !this.stats.has(pid)) return undefined;
        if (this.cheers.has(pid)) this.cheers.delete(pid); else this.cheers.add(pid);
        return this.room.emitGameState();
      case 'timer': // chrono écrit sur la carte ; le relancer le fait repartir
        if (this.phase !== 'PROMPT' || !this.sec || !(mine || isHost)) return undefined;
        this.timerEnds = Date.now() + this.sec * 1000;
        return this.room.emitGameState();
      case 'forgot': { // pris en flagrant délit : il ne faisait plus son gage
        const r = this.running.find((x) => x.n === payload?.n);
        if (!r || r.id === pid || this.phase === 'GAME_OVER') return undefined;
        this.running = this.running.filter((x) => x !== r);
        const s = this.stats.get(r.id); if (s) { s.score -= FORGOT; s.oublis = (s.oublis || 0) + 1; }
        this.room.broadcast('game:event', { type: 'forgot', id: r.id });
        return this.room.emitGameState();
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
      serverNow: Date.now(),
      turn: this.turn, total: this.total(),
      sec: this.sec, timerEnds: this.timerEnds || null,
      cheers: [...this.cheers], cheersNeeded: this.options.cheer ? this.cheersNeeded() : 0, last: this.last,
      running: this.running.map(({ n, id, text }) => ({ n, id, text })),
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
