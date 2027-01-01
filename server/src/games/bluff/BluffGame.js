import { TableGame } from '../kit/TableGame.js';
import { FACTS } from './facts.js';
import { oneOf } from '../kit/settings.js';

/**
 * Le Bluff : une phrase vraie avec un trou. Chacun invente une fausse réponse crédible (WRITE),
 * puis tout le monde cherche la vraie parmi les propositions (VOTE) → REVEAL → … → GAME_OVER.
 * REVEAL démasque un par un les bluffs qui ont piégé quelqu'un (step), et garde la vérité pour la fin.
 * Trouver la vérité et piéger les autres rapportent des points (réglables).
 */
const ROUNDS = [3, 5, 8, 12, 20];
const SECS = [30, 45, 60, 90, 120];
const VOTE_SECS = [20, 30, 45, 60, 90];
const FILLS = [0, 4, 5, 6]; // réponses au minimum : le jeu complète avec des fausses
const REVEAL_MS = 60_000;
const FIRST_MS = 2500; // le temps de relever la tête
const STEP_MS = 5000; // un bluff démasqué
const MAX_LEN = 60;
const DEFAULTS = { rounds: 8, writeSec: 60, voteSec: 45, fill: 4, truthPts: 2, trapPts: 1, final: 1 };

const ARTICLE = /^\s*(?:(?:un|une|des|du|de|le|la|les|au|aux|en|a)\s+|[dl]['’]\s*)+/;
const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/’/g, '\'');
/** Sans accents, sans article, sans pluriel : « des Briques » et « une brique » sont le même bluff. */
export const norm = (s) => plain(s).replace(ARTICLE, '').replace(/([a-z]{3,})[sx]\b/g, '$1').replace(/[^a-z0-9]/g, '');

/** Même réponse, à une lettre oubliée près (« chewing-gun » reste différent, « sirop d'erabl » non). */
export function same(a, b) {
  let [x, y] = [norm(a), norm(b)];
  if (x === y) return true;
  if (x.length > y.length) [x, y] = [y, x];
  if (x.length < 6 || y.length - x.length !== 1 || x[0] !== y[0]) return false;
  for (let i = 1; i < y.length; i++) if (y.slice(0, i) + y.slice(i + 1) === x) return true;
  return false;
}

/** « contre des ___ » + « des lapins » → « lapins » : rien dans la forme ne doit trahir le bluff. */
export function fit(text, fact) {
  const before = plain(fact.text.split('___')[0]).trim().split(/[\s']+/).at(-1);
  const first = plain(text).split(/[\s']+/)[0];
  const det = ['un', 'une', 'des', 'du', 'les', 'le', 'la', 'aux', 'au', 'de', 'seul'];
  const cut = first === before || (det.includes(before) && !ARTICLE.test(plain(fact.answer)) && ARTICLE.test(plain(text)));
  const rest = cut ? text.replace(/^\s*[^\s'’]+['’\s]\s*/, '') : text;
  return norm(rest) ? rest : text;
}

export class BluffGame extends TableGame {
  static id = 'bluff';
  static label = 'Le Bluff';
  static minPlayers = 2;
  static maxPlayers = 14;
  static teams = { solo: true };
  static live = ['writeSec', 'voteSec', 'fill', 'truthPts', 'trapPts', 'final'];

  static getOptionsManifest() { return { defaults: DEFAULTS, rounds: ROUNDS, writeSecs: SECS, facts: FACTS.length }; }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      rounds: oneOf(o.rounds, ROUNDS, DEFAULTS.rounds), writeSec: oneOf(o.writeSec, SECS, DEFAULTS.writeSec), voteSec: oneOf(o.voteSec, VOTE_SECS, DEFAULTS.voteSec),
      fill: oneOf(o.fill, FILLS, DEFAULTS.fill), truthPts: oneOf(o.truthPts, [1, 2, 3], DEFAULTS.truthPts), trapPts: oneOf(o.trapPts, [1, 2, 3], DEFAULTS.trapPts), final: oneOf(o.final, [1, 2], DEFAULTS.final),
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = BluffGame.sanitize(options);
    this._clear();
  }

  _clear() { this.round = 0; this.deck = []; this.fact = null; this.lies = new Map(); this.choices = []; this.votes = new Map(); this.fooled = new Map(); this.found = new Map(); this.best = null; this.order = []; this.step = 0; this.before = []; this.endsAt = null; this.gains = {}; }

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
    this.lies = new Map(); this.votes = new Map(); this.choices = []; this.gains = {}; this.order = []; this.step = 0;
    this.example = this.shuffle(this.fact.decoys)[0]; // montre la forme attendue, sans rien dire de la vérité
    this.until(this.options.writeSec * 1000, () => this._vote());
    this.setPhase('WRITE');
  }

  _vote() {
    if (this.phase !== 'WRITE') return;
    const list = [];
    for (const [id, text] of this.lies) {
      const twin = list.find((c) => same(c.text, text));
      if (twin) twin.by.push(id); else list.push({ text, by: [id], truth: false });
    }
    // l'exemple montré pendant l'écriture ne sert de fausse piste qu'en dernier recours
    for (const d of [...this.shuffle(this.fact.decoys.filter((x) => x !== this.example)), this.example]) {
      if (list.length + 1 >= Math.max(2, this.options.fill)) break; // il faut toujours au moins un piège
      if (d && !list.some((c) => same(c.text, d))) list.push({ text: d, by: [], truth: false });
    }
    list.push({ text: this.fact.answer, by: [], truth: true });
    this.choices = this.shuffle(list);
    this.until(this.options.voteSec * 1000, () => this._reveal());
    this.setPhase('VOTE');
  }

  /** Dernière question : les points peuvent compter double. */
  get factor() { return this.round >= this.deck.length ? this.options.final : 1; }
  get done() { return this.step > this.order.length; }
  _votersOf(i) { return [...this.votes].filter(([, v]) => v === i).map(([id]) => id); }

  _reveal() {
    if (this.phase !== 'VOTE') return;
    this.gains = {}; this.before = this.ranking();
    const give = (id, n) => { this.add(id, n * this.factor); this.gains[id] = (this.gains[id] || 0) + n * this.factor; };
    for (const [id, i] of this.votes) {
      const c = this.choices[i];
      if (c.truth) { give(id, this.options.truthPts); this.found.set(id, (this.found.get(id) || 0) + 1); } else for (const a of c.by) if (!this.sameTeam(a, id)) { give(a, this.options.trapPts); this.fooled.set(a, (this.fooled.get(a) || 0) + 1); }
    }
    const n = this.choices.map((_, i) => this._votersOf(i).length);
    this.choices.forEach((c, i) => { if (c.by.length && n[i] > (this.best?.n || 0)) this.best = { text: c.text, sentence: this.fact.text, by: [...c.by], n: n[i] }; });
    this.order = this.choices.map((_, i) => i).filter((i) => !this.choices[i].truth && n[i]).sort((a, b) => n[a] - n[b]);
    this.step = 0;
    if (this.order.length) this.until(FIRST_MS, () => this._unmask()); else this._showAll();
    this.setPhase('REVEAL');
  }

  /** Démasque le bluff suivant ; après le dernier, la vérité. */
  _unmask() {
    if (this.phase !== 'REVEAL' || this.done) return;
    if (this.step >= this.order.length) this._showAll();
    else { this.step += 1; this.until(STEP_MS, () => this._unmask()); }
    this.room.emitGameState();
  }

  /** Tout est montré : on commente, puis quelqu'un passe à la suite. */
  _showAll() { this.step = this.order.length + 1; this.until(REVEAL_MS, () => this._next()); }

  _next() {
    if (this.round >= this.deck.length || this.here().length < 2) { this.clearAllTimers(); this.endsAt = null; return this.setPhase('GAME_OVER'); }
    this._write();
  }

  _isTruth(text) {
    return [this.fact.answer, ...this.fact.also].some((a) => same(a, text));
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
      const text = String(payload?.text ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.…]+$/, '').slice(0, MAX_LEN).trim();
      if (!text || !norm(text)) return;
      const lie = fit(text, this.fact);
      if (this._isTruth(lie)) return this.say(pid, 'C\'est la vraie réponse ! Garde-la pour toi et invente autre chose.', 'TRUTH');
      this.know(pid);
      this.lies.set(pid, lie);
      return this._check();
    }
    if (type === 'edit' && this.phase === 'WRITE') { this.lies.delete(pid); return this.room.emitGameState(); }
    if (type === 'vote' && this.phase === 'VOTE') {
      const c = this.choices[payload?.i];
      if (!c || this.votes.has(pid)) return;
      if (c.by.includes(pid)) return this.say(pid, 'C\'est ton propre bluff !', 'OWN');
      if (c.by.some((id) => this.sameTeam(id, pid))) return this.say(pid, 'C\'est le bluff de ton équipe !', 'OWN');
      this.know(pid);
      this.votes.set(pid, payload.i);
      return this._check();
    }
    if (type === 'next' && this.isHost(pid)) {
      if (this.phase === 'WRITE') return this._vote();
      if (this.phase === 'VOTE') return this._reveal();
      if (this.phase === 'REVEAL') { if (this.done) return this._next(); this._showAll(); return this.room.emitGameState(); }
    }
  }

  getPublicState() {
    const show = this.phase === 'REVEAL' && this.done; // la vérité ne part vers les téléphones qu'à la fin
    const cards = { VOTE: (c) => ({ text: c.text }), REVEAL: show ? (c, i) => ({ text: c.text, truth: c.truth, by: c.by, votes: this._votersOf(i) }) : (c) => ({ text: c.text }) }[this.phase];
    const now = this.phase === 'REVEAL' && !show && this.step ? this.order[this.step - 1] : null;
    const top = (m) => { const n = Math.max(0, ...m.values()); return n ? { ids: [...m].filter(([, x]) => x === n).map(([id]) => id), n } : null; };
    return {
      phase: this.phase, options: this.options, serverNow: Date.now(), endsAt: this.phase === 'REVEAL' ? null : this.endsAt,
      round: this.round, rounds: this.deck.length, factor: this.factor,
      text: this.fact?.text || null,
      example: this.phase === 'WRITE' ? this.example : null,
      answer: show ? this.fact.answer : null,
      players: this.people(),
      doneIds: [...(this.phase === 'WRITE' ? this.lies.keys() : this.votes.keys())],
      choices: cards ? this.choices.map(cards) : [],
      shown: show, step: this.step, steps: this.order.length,
      spot: now === null ? null : { text: this.choices[now].text, by: this.choices[now].by, votes: this._votersOf(now) },
      gains: show ? this.gains : {},
      ranking: this.phase === 'REVEAL' && !show ? this.before : this.ranking(),
      ...(this.phase === 'GAME_OVER' ? { liars: top(this.fooled), finders: top(this.found), best: this.best } : {}),
    };
  }

  /** Le maître du jeu suit les bluffs qui arrivent, puis lit la liste en sachant qui a écrit quoi. */
  getMasterState() {
    if (this.phase === 'WRITE') return { gmInfo: [{ label: 'La vraie réponse', text: this.fact.answer }, ...[...this.lies].map(([id, text]) => ({ label: this.person(id).pseudo, text }))] };
    return this.phase === 'VOTE' ? { authors: this.choices.map((c) => (c.truth ? 'LA VRAIE RÉPONSE' : c.by.length ? c.by.map((id) => this.person(id).pseudo).join(', ') : 'le jeu')) } : {};
  }

  getPrivateStateFor(pid) {
    return { myLie: this.lies.get(pid) || null, mine: this.choices.findIndex((c) => c.by.includes(pid)), mates: this.lineup ? this.choices.map((c, i) => (!c.by.includes(pid) && c.by.some((id) => this.sameTeam(id, pid)) ? i : -1)).filter((i) => i >= 0) : [], myVote: this.votes.get(pid) ?? null };
  }
}
