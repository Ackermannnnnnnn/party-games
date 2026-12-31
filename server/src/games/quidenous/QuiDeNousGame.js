import { TableGame, customCards } from '../kit/TableGame.js';
import { PREFERE, QUI } from './questions.js';

/**
 * Qui de nous ? : on vote en secret pour un joueur (« Qui de nous arriverait en retard… ? »)
 * ou entre deux choix (« Tu préfères… »). Voter comme la majorité rapporte un point.
 * VOTE → RESULT → … → GAME_OVER
 */
const COUNTS = [10, 15, 20, 30];
const MODES = ['qui', 'prefere', 'mix'];
const VOTE_MS = 40_000;
const RESULT_MS = 60_000;
const DEFAULTS = { mode: 'mix', count: 15, custom: '', customOnly: false };

export class QuiDeNousGame extends TableGame {
  static id = 'quidenous';
  static label = 'Qui de nous ?';
  static minPlayers = 3;
  static maxPlayers = 20;

  static getOptionsManifest() { return { defaults: DEFAULTS, counts: COUNTS, total: { qui: QUI.length, prefere: PREFERE.length } }; }

  constructor(room, options = {}) {
    super(room, options);
    const o = { ...DEFAULTS, ...(options || {}) };
    this.options = { mode: MODES.includes(o.mode) ? o.mode : 'mix', count: COUNTS.includes(Number(o.count)) ? Number(o.count) : 15 };
    this.mine = customCards(o.custom, { len: 140 });
    this.onlyMine = o.customOnly === true && this.mine.length > 0;
    this._clear();
  }

  _clear() { this.deck = []; this.n = 0; this.q = null; this.votes = new Map(); this.endsAt = null; this.named = new Map(); this.result = null; }

  /** Une ligne avec « | » est un « Tu préfères », sinon un « Qui de nous ». */
  _parse(line) {
    const two = line.split('|').map((x) => x.trim()).filter(Boolean);
    if (two.length >= 2) return { t: 'prefere', a: two[0], b: two[1] };
    return { t: 'qui', text: line.replace(/^qui de nous\s*/i, '').replace(/\s*\?*$/, ' ?') };
  }

  start() {
    this.resetTable();
    this._clear();
    const mine = this.mine.map((l) => this._parse(l));
    const base = this.onlyMine ? [] : [
      ...(this.options.mode !== 'prefere' ? QUI.map((text) => ({ t: 'qui', text })) : []),
      ...(this.options.mode !== 'qui' ? PREFERE.map(([a, b]) => ({ t: 'prefere', a, b })) : []),
    ];
    const seen = new Set(this.room._quiSeen || []);
    const key = (q) => q.text || q.a;
    const fresh = this.shuffle(base.filter((q) => !seen.has(key(q))));
    // les cartes de l'hôte passent toujours, mélangées aux autres
    const rest = [...fresh, ...this.shuffle(base.filter((q) => seen.has(key(q))))];
    const own = this.shuffle(mine).slice(0, this.options.count);
    this.deck = this.shuffle([...own, ...rest.slice(0, this.options.count - own.length)]);
    this.room._quiSeen = [...this.deck.map(key), ...(this.room._quiSeen || [])].slice(0, 80);
    this._ask();
  }

  _ask() {
    this.q = this.deck[this.n];
    this.n += 1;
    this.votes = new Map(); this.result = null;
    this.targets = this.here();
    this.until(VOTE_MS, () => this._show());
    this.setPhase('VOTE');
  }

  _show() {
    if (this.phase !== 'VOTE') return;
    const tally = new Map();
    for (const v of this.votes.values()) tally.set(v, (tally.get(v) || 0) + 1);
    const max = Math.max(0, ...tally.values());
    const top = [...tally].filter(([, c]) => c === max).map(([v]) => v);
    // il faut une vraie majorité relative : un vote éparpillé ne rapporte rien
    const winners = max >= 2 ? top : [];
    for (const [id, v] of this.votes) if (winners.includes(v)) this.add(id, 1);
    if (this.q.t === 'qui') for (const id of winners) this.named.set(id, (this.named.get(id) || 0) + 1);
    this.result = { tally: Object.fromEntries(tally), top: winners, votes: Object.fromEntries(this.votes) };
    this.until(RESULT_MS, () => this._next());
    this.setPhase('RESULT');
  }

  _next() {
    if (this.n >= this.deck.length || this.here().length < 2) { this.clearAllTimers(); this.endsAt = null; return this.setPhase('GAME_OVER'); }
    this._ask();
  }

  _check() {
    if (this.phase === 'VOTE' && this.here().every((id) => this.votes.has(id))) return this._show();
    this.room.emitGameState();
  }

  onPlayerLeft() { this._check(); }
  onPresence() { this._check(); }

  handleAction(pid, type, payload) {
    if (this.common(pid, type)) return;
    if (type === 'vote' && this.phase === 'VOTE') {
      const v = String(payload?.v ?? '');
      if (this.q.t === 'prefere' ? !['a', 'b'].includes(v) : !this.targets.includes(v)) return;
      this.know(pid);
      this.votes.set(pid, v);
      return this._check();
    }
    if (type === 'next' && this.isHost(pid)) { if (this.phase === 'VOTE') this._show(); else if (this.phase === 'RESULT') this._next(); }
    if (type === 'finish' && this.isHost(pid) && this.phase !== 'GAME_OVER') { this.clearAllTimers(); this.endsAt = null; this.setPhase('GAME_OVER'); }
  }

  getPublicState() {
    return {
      phase: this.phase, options: this.options, serverNow: Date.now(), endsAt: this.endsAt,
      n: this.n, total: this.deck.length,
      question: this.q,
      players: this.people(),
      targets: this.targets || [],
      doneIds: [...this.votes.keys()],
      result: this.phase === 'RESULT' ? this.result : null,
      ranking: this.ranking(),
      named: this.phase === 'GAME_OVER' ? [...this.named].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ id, n })) : [],
    };
  }

  getPrivateStateFor(pid) { return { myVote: this.votes.get(pid) ?? null }; }
}
