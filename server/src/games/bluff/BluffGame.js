import { TableGame } from '../kit/TableGame.js';
import { FACTS } from './facts.js';

/**
 * Le Bluff : une phrase vraie avec un trou. Chacun invente une fausse réponse crédible (WRITE),
 * puis tout le monde cherche la vraie parmi les propositions (VOTE) → REVEAL → … → GAME_OVER.
 * Trouver la vérité : 2 points. Chaque joueur piégé par ton bluff : 1 point.
 */
const ROUNDS = [5, 8, 12];
const SECS = [45, 60, 90];
const VOTE_MS = 45_000;
const REVEAL_MS = 60_000;
const MIN_CHOICES = 4;
const MAX_LEN = 60;
const DEFAULTS = { rounds: 8, writeSec: 60 };

export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe')
  .replace(/^\s*(d'|l'|un |une |des |du |de la |de l'|de |le |la |les |au |aux |en |a la |a )+/g, '').replace(/[^a-z0-9]/g, '');

export class BluffGame extends TableGame {
  static id = 'bluff';
  static label = 'Le Bluff';
  static minPlayers = 2;
  static maxPlayers = 14;

  static getOptionsManifest() { return { defaults: DEFAULTS, rounds: ROUNDS, writeSecs: SECS, facts: FACTS.length }; }

  constructor(room, options = {}) {
    super(room, options);
    const o = { ...DEFAULTS, ...(options || {}) };
    this.options = { rounds: ROUNDS.includes(Number(o.rounds)) ? Number(o.rounds) : 8, writeSec: SECS.includes(Number(o.writeSec)) ? Number(o.writeSec) : 60 };
    this._clear();
  }

  _clear() { this.round = 0; this.deck = []; this.fact = null; this.lies = new Map(); this.choices = []; this.votes = new Map(); this.fooled = new Map(); this.endsAt = null; this.gains = {}; }

  start() {
    this.resetTable();
    this._clear();
    // on ne repose pas les questions des dernières parties de cette room
    const seen = new Set(this.room._bluffSeen || []);
    const fresh = this.shuffle(FACTS.filter((f) => !seen.has(f.id)));
    this.deck = [...fresh, ...this.shuffle(FACTS.filter((f) => seen.has(f.id)))].slice(0, this.options.rounds);
    this.room._bluffSeen = [...this.deck.map((f) => f.id), ...(this.room._bluffSeen || [])].slice(0, FACTS.length - 15);
    this._write();
  }

  _write() {
    this.fact = this.deck[this.round];
    this.round += 1;
    this.lies = new Map(); this.votes = new Map(); this.choices = []; this.gains = {};
    this.until(this.options.writeSec * 1000, () => this._vote());
    this.setPhase('WRITE');
  }

  _vote() {
    if (this.phase !== 'WRITE') return;
    const byKey = new Map();
    for (const [id, text] of this.lies) {
      const k = norm(text);
      if (byKey.has(k)) byKey.get(k).by.push(id); else byKey.set(k, { text, by: [id] });
    }
    const list = [...byKey.values()].map((c) => ({ ...c, truth: false }));
    for (const d of this.shuffle(this.fact.decoys)) {
      if (list.length + 1 >= MIN_CHOICES) break;
      if (!byKey.has(norm(d))) list.push({ text: d, by: [], truth: false });
    }
    list.push({ text: this.fact.answer, by: [], truth: true });
    this.choices = this.shuffle(list);
    this.until(VOTE_MS, () => this._reveal());
    this.setPhase('VOTE');
  }

  _reveal() {
    if (this.phase !== 'VOTE') return;
    this.gains = {};
    const give = (id, n) => { this.add(id, n); this.gains[id] = (this.gains[id] || 0) + n; };
    for (const [id, i] of this.votes) {
      const c = this.choices[i];
      if (c.truth) give(id, 2);
      else for (const a of c.by) { give(a, 1); this.fooled.set(a, (this.fooled.get(a) || 0) + 1); }
    }
    this.until(REVEAL_MS, () => this._next());
    this.setPhase('REVEAL');
  }

  _next() {
    if (this.round >= this.deck.length || this.here().length < 2) { this.clearAllTimers(); this.endsAt = null; return this.setPhase('GAME_OVER'); }
    this._write();
  }

  _isTruth(text) {
    const k = norm(text);
    return [this.fact.answer, ...this.fact.also].some((a) => norm(a) === k);
  }

  _check() {
    const ids = this.here();
    if (this.phase === 'WRITE' && ids.every((id) => this.lies.has(id))) this._vote();
    else if (this.phase === 'VOTE' && ids.every((id) => this.votes.has(id))) this._reveal();
    else this.room.emitGameState();
  }

  onPlayerLeft() { this._check(); }
  onPresence() { this._check(); }

  handleAction(pid, type, payload) {
    if (this.common(pid, type)) return;
    if (type === 'lie' && this.phase === 'WRITE') {
      const text = String(payload?.text ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.$/, '').slice(0, MAX_LEN);
      if (!text || !norm(text)) return;
      if (this._isTruth(text)) return this.say(pid, 'C\'est la vraie réponse ! Garde-la pour toi et invente autre chose.', 'TRUTH');
      this.know(pid);
      this.lies.set(pid, text);
      return this._check();
    }
    if (type === 'edit' && this.phase === 'WRITE') { this.lies.delete(pid); return this.room.emitGameState(); }
    if (type === 'vote' && this.phase === 'VOTE') {
      const c = this.choices[payload?.i];
      if (!c || this.votes.has(pid)) return;
      if (c.by.includes(pid)) return this.say(pid, 'C\'est ton propre bluff !', 'OWN');
      this.know(pid);
      this.votes.set(pid, payload.i);
      return this._check();
    }
    if (type === 'next' && this.isHost(pid)) {
      if (this.phase === 'WRITE') return this._vote();
      if (this.phase === 'VOTE') return this._reveal();
      if (this.phase === 'REVEAL') return this._next();
    }
  }

  getPublicState() {
    const show = this.phase === 'REVEAL';
    return {
      phase: this.phase, options: this.options, serverNow: Date.now(), endsAt: this.endsAt,
      round: this.round, rounds: this.deck.length,
      text: this.fact?.text || null,
      answer: show ? this.fact.answer : null,
      players: this.people(),
      doneIds: [...(this.phase === 'WRITE' ? this.lies.keys() : this.votes.keys())],
      choices: ['VOTE', 'REVEAL'].includes(this.phase) ? this.choices.map((c, i) => (show
        ? { text: c.text, truth: c.truth, by: c.by, votes: [...this.votes].filter(([, v]) => v === i).map(([id]) => id) } : { text: c.text })) : [],
      gains: show ? this.gains : {},
      ranking: this.ranking(),
      bestLiar: this.phase === 'GAME_OVER' ? [...this.fooled].sort((a, b) => b[1] - a[1]).slice(0, 1).map(([id, n]) => ({ id, n }))[0] || null : null,
    };
  }

  getPrivateStateFor(pid) {
    return { myLie: this.lies.get(pid) || null, mine: this.choices.findIndex((c) => c.by.includes(pid)), myVote: this.votes.get(pid) ?? null };
  }
}
