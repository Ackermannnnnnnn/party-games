import { TableGame, customCards } from '../kit/TableGame.js';
import { PREFERE, QUI } from './questions.js';
import { oneOf, yes } from '../kit/settings.js';

/**
 * Qui de nous ? : on vote en secret pour un joueur (« Qui de nous arriverait en retard… ? »)
 * ou entre deux choix (« Tu préfères… »). Voter comme la majorité rapporte un point.
 * VOTE → RESULT → … → GAME_OVER
 */
const COUNTS = [5, 10, 15, 20, 30, 50];
const MODES = ['qui', 'prefere', 'mix'];
const VOTE_SECS = [15, 25, 40, 60];
const SCORING = ['majorite', 'minorite', 'aucun'];
const RESULT_MS = 60_000;
const DEFAULTS = { mode: 'mix', count: 15, voteSec: 40, open: true, self: true, scoring: 'majorite' };

export class QuiDeNousGame extends TableGame {
  static id = 'quidenous';
  static label = 'Qui de nous ?';
  static minPlayers = 3;
  static maxPlayers = 20;
  static live = ['voteSec', 'open', 'self', 'scoring'];

  static getOptionsManifest() { return { defaults: DEFAULTS, counts: COUNTS, total: { qui: QUI.length, prefere: PREFERE.length } }; }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      mode: oneOf(o.mode, MODES, DEFAULTS.mode), count: oneOf(o.count, COUNTS, DEFAULTS.count), voteSec: oneOf(o.voteSec, VOTE_SECS, DEFAULTS.voteSec),
      open: yes(o.open, DEFAULTS.open),   // on montre qui a voté quoi
      self: yes(o.self, DEFAULTS.self),   // on peut voter pour soi
      scoring: oneOf(o.scoring, SCORING, DEFAULTS.scoring),
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    const o = options || {};
    this.options = QuiDeNousGame.sanitize(o);
    this.mine = customCards(o.custom, { len: 140 });
    this.onlyMine = o.customOnly === true && this.mine.length > 0;
    this._clear();
  }

  _clear() { this.deck = []; this.n = 0; this.q = null; this.votes = new Map(); this.endsAt = null; this.named = new Map(); this.titles = new Map(); this.pairs = new Map(); this.result = null; }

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
    const seen = new Set(this.room._quiSeen || []);
    const key = (q) => q.text || q.a;
    // jamais vues d'abord
    const fresh = (list) => [...this.shuffle(list.filter((q) => !seen.has(key(q)))), ...this.shuffle(list.filter((q) => seen.has(key(q))))];
    const qui = this.onlyMine || this.options.mode === 'prefere' ? [] : fresh(QUI.map((text) => ({ t: 'qui', text })));
    const pref = this.onlyMine || this.options.mode === 'qui' ? [] : fresh(PREFERE.map(([a, b]) => ({ t: 'prefere', a, b })));
    // les cartes de l'hôte passent toujours, mélangées aux autres ; les deux sortes de questions alternent
    const own = this.shuffle(mine).slice(0, this.options.count);
    const rest = [];
    for (let i = 0; i < Math.max(qui.length, pref.length); i++) rest.push(...[qui[i], pref[i]].filter(Boolean));
    this.deck = own.length ? this.shuffle([...own, ...rest.slice(0, this.options.count - own.length)]) : rest.slice(0, this.options.count);
    this.room._quiSeen = [...this.deck.map(key), ...(this.room._quiSeen || [])].slice(0, 180);
    this._ask();
  }

  _ask() {
    this.q = this.deck[this.n];
    this.n += 1;
    this.votes = new Map(); this.result = null;
    this.targets = this.here();
    this.until(this.options.voteSec * 1000, () => this._show());
    this.setPhase('VOTE');
  }

  _show() {
    if (this.phase !== 'VOTE') return;
    const tally = new Map();
    for (const v of this.votes.values()) tally.set(v, (tally.get(v) || 0) + 1);
    const max = Math.max(0, ...tally.values());
    const top = [...tally].filter(([, c]) => c === max).map(([v]) => v);
    // il faut une vraie majorité relative : un vote éparpillé ne rapporte rien
    const tie = top.length > 1;
    // « Tu préfères » à moitié-moitié : il n'y a pas de majorité
    const winners = max >= 2 && !(tie && this.q.t === 'prefere') ? top : [];
    // minorité : le point va à ceux qui ont voté autrement que les autres
    const scored = this.options.scoring === 'majorite' ? (v) => winners.includes(v) : this.options.scoring === 'minorite' ? (v) => winners.length > 0 && !winners.includes(v) : () => false;
    for (const [id, v] of this.votes) if (scored(v)) this.add(id, 1);
    if (this.q.t === 'qui') for (const id of winners) { this.named.set(id, (this.named.get(id) || 0) + 1); this.titles.set(id, [...(this.titles.get(id) || []), { text: this.q.text, n: max }]); }
    const voted = [...this.votes]; // qui vote comme qui, pour la fin
    voted.forEach(([a, x], i) => voted.slice(i + 1).forEach(([b, y]) => { const k = [a, b].sort().join(' '); const c = this.pairs.get(k) || { same: 0, n: 0 }; c.n += 1; if (x === y) c.same += 1; this.pairs.set(k, c); }));
    this.result = { tally: Object.fromEntries(tally), top: winners, votes: this.options.open ? Object.fromEntries(this.votes) : {}, scored: [...this.votes].filter(([, v]) => scored(v)).map(([id]) => id), tie: tie && max >= 2 };
    this.until(RESULT_MS, () => this._next());
    this.setPhase('RESULT');
  }

  _next() {
    if (this.n >= this.deck.length || this.here().length < 2) return this._over();
    this._ask();
  }

  _over() { this.clearAllTimers(); this.endsAt = null; this.links = this._links(); this.setPhase('GAME_OVER'); }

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
      if (this.q.t === 'prefere' ? !['a', 'b'].includes(v) : !this.targets.includes(v) || (!this.options.self && v === pid)) return;
      this.know(pid);
      this.votes.set(pid, v);
      return this._check();
    }
    if (type === 'next' && this.isHost(pid)) { if (this.phase === 'VOTE') this._show(); else if (this.phase === 'RESULT') this._next(); }
    if (type === 'finish' && this.isHost(pid) && this.phase !== 'GAME_OVER') this._over();
  }

  /** Les deux qui votent le plus souvent pareil, et les deux qui ne sont jamais d'accord. */
  _links() {
    const list = [...this.pairs].filter(([, c]) => c.n >= 3).map(([k, c]) => ({ ids: k.split(' '), ...c, rate: c.same / c.n }));
    if (!this.options.open || this.names.size < 4 || !list.length) return {};
    const by = this.shuffle(list).sort((a, b) => b.rate - a.rate || b.n - a.n);
    return { twins: by[0].same >= 2 ? by[0] : null, foes: by.length > 1 && by.at(-1).rate < by[0].rate ? by.at(-1) : null };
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
      ...(this.phase === 'GAME_OVER' ? { titles: [...this.titles].map(([id, l]) => ({ id, list: [...l].sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.text) })), ...this.links } : {}),
    };
  }

  getPrivateStateFor(pid) { return { myVote: this.votes.get(pid) ?? null }; }
}
