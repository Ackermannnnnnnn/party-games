import { TableGame, customCards } from '../kit/TableGame.js';
import { cardsFor, cleanCategories, listCategories } from '../mimes/words.js';
import { matches } from '../blindtest/BlindTestGame.js';
import { sanitizeStrokes, MAX_STROKES } from '../telephone/drawing.js';
import { freshOrder, markSeen } from '../kit/fresh.js';
import { easyFor } from './easy.js';
import { KINDS, between, ofKind, oneOf } from '../kit/settings.js';

/**
 * Dessine, devine : un joueur dessine en direct, les autres tapent ce qu'ils reconnaissent.
 * Mode Réunis (oral) : on crie sa réponse, le dessinateur touche le nom de celui qui a trouvé.
 * CHOOSE (3 mots au choix) → DRAW → REVEAL → … → GAME_OVER (galerie)
 *
 * Le dessin voyage trait par trait (événement « draw ») : le renvoyer en entier à chaque réponse serait trop lourd.
 */
const SECS = [40, 60, 80, 100, 120, 180];
const HINTS = { 0: [], 1: [0.45, 0.65, 0.82], 2: [0.25, 0.4, 0.55, 0.7, 0.82, 0.92] };
const TOOLS = ['tout', 'mono', 'trait']; // défis : une seule couleur, ou sans annuler ni effacer
const CHOOSE_MS = 20_000;
const REVEAL_MS = 8_000;
const GALLERY = 18;
const DEFAULTS = { laps: 1, drawSec: 80, hints: 1, categories: [], choices: 3, stop: 'tous', tools: 'tout', kind: 'simple' };

export class DessinGame extends TableGame {
  static id = 'dessin';
  static label = 'Dessine, devine';
  static minPlayers = 2;
  static maxPlayers = 14;
  static teams = { solo: true };
  static masterActions = ['award'];
  static live = ['drawSec', 'hints', 'choices', 'stop', 'tools'];

  static getOptionsManifest() { return { defaults: DEFAULTS, drawSecs: SECS, categories: listCategories() }; }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      laps: between(o.laps, 1, 5, 1),
      drawSec: oneOf(o.drawSec, SECS, DEFAULTS.drawSec),
      hints: o.hints === false ? 0 : o.hints === true ? 1 : oneOf(o.hints, [0, 1, 2], DEFAULTS.hints),
      categories: cleanCategories(o.categories),
      choices: between(o.choices, 1, 5, DEFAULTS.choices),
      stop: oneOf(o.stop, ['tous', 'premier'], DEFAULTS.stop), // on s'arrête quand tout le monde a trouvé, ou au premier
      tools: oneOf(o.tools, TOOLS, DEFAULTS.tools),
      kind: oneOf(o.kind, KINDS, DEFAULTS.kind),
      oral: o.oral === true,
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    const o = options || {};
    this.options = DessinGame.sanitize(o);
    this.mine = customCards(o.custom, { len: 40 });
    this.onlyMine = o.customOnly === true && this.mine.length >= 3;
    this._clear();
  }

  _clear() {
    this.queue = []; this.pile = []; this.turn = 0; this.turns = 0;
    this.drawerId = null; this.choices = []; this.word = null; this.ops = []; this.key = 0;
    this.found = new Map(); this.feed = []; this.revealed = new Set(); this.endsAt = null; this.gains = {}; this.gallery = [];
  }

  start() {
    this.resetTable();
    this._clear();
    const ids = this.seating(this.here());
    for (let l = 0; l < this.options.laps; l++) this.queue.push(...ids);
    this._refill();
    this._next();
  }

  _refill() {
    const own = this.mine.map((w) => ({ w, icon: '✍️' }));
    this.pile = freshOrder(this.room, this.onlyMine ? [] : this._words(), own, { spread: true });
  }

  /** « Faciles à dessiner » : notre liste ; « tout » : cette liste et toutes les autres cartes. */
  _words() {
    const { categories, kind } = this.options; const easy = easyFor(categories);
    if (kind === 'phrase') return ofKind(cardsFor(categories), kind);
    if (kind === 'simple') return easy.length >= 20 ? easy : ofKind(cardsFor(categories), kind);
    const seen = new Set(easy.map((c) => c.w)); return [...easy, ...cardsFor(categories).filter((c) => !seen.has(c.w))];
  }

  _next() {
    this.clearAllTimers();
    this.drawerId = this.queue.shift() || null;
    if (!this.drawerId || this.here().length < 2) return this._over();
    if (this.room.players.get(this.drawerId)?.connected === false) return this._next();
    this.turn += 1; this.key += 1;
    this.word = null; this.ops = []; this.found = new Map(); this.feed = []; this.revealed = new Set(); this.gains = {};
    if (this.pile.length < this.options.choices) this._refill();
    this.choices = this.pile.splice(0, this.options.choices);
    markSeen(this.room, this.choices.map((c) => c.w));
    if (this.choices.length === 1) { // rien à choisir : le temps de voir qui dessine
      this.until(4000, () => this._choose(0));
      return this.setPhase('CHOOSE');
    }
    this.until(CHOOSE_MS, () => this._choose(0));
    this.setPhase('CHOOSE');
  }

  _choose(i) {
    if (this.phase !== 'CHOOSE') return;
    const c = this.choices[i] || this.choices[0];
    this.word = c.w; this.icon = c.icon;
    this.startedAt = Date.now();
    this.drawMs = this.options.drawSec * 1000;
    this.until(this.drawMs, () => this._reveal());
    // en équipes, les autres peuvent voler le mot à partir de la moitié du temps
    this.stealAt = this.lineup ? this.startedAt + this.drawMs / 2 : null;
    if (this.stealAt) this.setTimer(this.drawMs / 2 + 20, () => { this.room.broadcast('game:event', { type: 'steal', payload: {} }); this.room.emitGameState(); });
    for (const f of HINTS[this.options.hints]) this.setTimer(this.drawMs * f, () => this._hint());
    this.setPhase('DRAW');
  }

  /** Révèle une lettre de plus (jamais plus du tiers du mot, ou de la moitié si l'hôte veut beaucoup d'indices). */
  _hint() {
    const letters = [...this.word].map((ch, i) => (/[\p{L}\p{N}]/u.test(ch) ? i : -1)).filter((i) => i >= 0);
    const left = letters.filter((i) => !this.revealed.has(i));
    if (this.revealed.size + 1 > letters.length / (this.options.hints === 2 ? 2 : 3) || !left.length) return;
    this.revealed.add(this.pickRandom(left));
    this.room.emitGameState();
  }

  /** « _ _ u _   _ _ _ » : les espaces, tirets et apostrophes sont visibles. */
  mask() { return this.word ? [...this.word].map((ch, i) => (/[\p{L}\p{N}]/u.test(ch) && !this.revealed.has(i) ? '_' : ch)) : null; }

  _frac() { return Math.max(0, Math.min(1, (this.endsAt - Date.now()) / this.drawMs)); }

  _hit(id) {
    const pts = 50 + Math.round(100 * this._frac());
    this.found.set(id, pts);
    this.add(id, pts); this.gains[id] = pts;
    this.room.broadcast('game:event', { type: 'found', payload: { id } });
  }

  _guessers() { return this.here().filter((id) => id !== this.drawerId); }
  /** En équipes : ses coéquipiers d'abord, tout le monde à partir de la moitié du temps. */
  _mayGuess(id) { return !this.lineup || this.sameTeam(id, this.drawerId) || Date.now() >= this.stealAt; }

  _reveal() {
    if (this.phase !== 'DRAW') return;
    const n = Math.max(1, this._guessers().length);
    const stolen = this.lineup && ![...this.found.keys()].some((id) => this.sameTeam(id, this.drawerId));
    this.stolen = stolen && this.found.size ? this.teamOf([...this.found.keys()][0]) : null;
    if (this.found.size && !stolen) {
      const pts = this.options.oral || this.lineup ? 75 : Math.round((150 * Math.min(this.found.size, n)) / n);
      this.add(this.drawerId, pts); this.gains[this.drawerId] = pts;
    }
    if (this.ops.length) this.gallery.push({ by: this.drawerId, word: this.word, ops: this.ops, found: this.found.size });
    if (this.gallery.length > GALLERY) this.gallery.shift();
    this.until(REVEAL_MS, () => this._next());
    this.setPhase('REVEAL');
  }

  _over() { this.clearAllTimers(); this.endsAt = null; this.drawerId = null; this.setPhase('GAME_OVER'); }

  _checkAll() {
    const g = this._guessers();
    if (this.phase === 'DRAW' && (!g.length || (this.lineup && this.found.size) || g.every((id) => this.found.has(id)) || (this.options.stop === 'premier' && this.found.size))) this._reveal();
    else this.room.emitGameState();
  }

  onPlayerJoinedMidGame(id) { if (this.phase !== 'GAME_OVER') { this.know(id); this.queue.push(id); } this.room.emitGameState(); }

  onPlayerLeft(id) {
    this.queue = this.queue.filter((x) => x !== id);
    if (this.phase === 'GAME_OVER') return this.room.emitGameState();
    if (this.here().length < 2) return this._over();
    if (id === this.drawerId) return this.phase === 'DRAW' ? this._reveal() : this._next();
    this._checkAll();
  }

  _push(event) { this.room.broadcast('game:event', { type: 'draw', payload: { key: this.key, ...event } }); }

  handleAction(pid, type, payload) {
    if (this.common(pid, type)) return;
    const mine = pid === this.drawerId;
    switch (type) {
      case 'choose': if (mine && this.phase === 'CHOOSE') this._choose(payload?.i); return;
      case 'op': { // un trait ou un remplissage de plus
        if (!mine || this.phase !== 'DRAW' || payload?.key !== this.key || this.ops.length >= MAX_STROKES) return;
        const ok = sanitizeStrokes([...this.ops, payload.op]);
        if (!ok || ok.length !== this.ops.length + 1) return this._push({ ops: this.ops });
        this.ops = ok;
        this._push({ n: ok.length, op: ok.at(-1) });
        return;
      }
      case 'live': // trait en cours, pour l'aperçu : ni vérifié en détail, ni gardé
        if (mine && this.phase === 'DRAW' && Array.isArray(payload?.op?.p) && payload.op.p.length <= 1200) {
          const one = sanitizeStrokes([payload.op]);
          if (one?.length) this._push({ live: one[0] });
        }
        return;
      case 'set': { // annuler, tout effacer
        if (!mine || this.phase !== 'DRAW' || payload?.key !== this.key) return;
        const ok = sanitizeStrokes(payload?.ops);
        if (ok && !(this.options.tools === 'trait' && ok.length < this.ops.length)) { this.ops = ok; this._push({ ops: ok }); }
        return;
      }
      case 'sync': this.room.emitToPlayer(pid, 'game:event', { type: 'draw', payload: { key: this.key, ops: this.ops } }); return;
      case 'guess': {
        if (this.phase !== 'DRAW' || mine || this.options.oral || this.found.has(pid)) return;
        const text = String(payload?.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 50);
        if (!text) return;
        if (!this._mayGuess(pid)) return this.say(pid, `Laisse chercher son équipe : tu pourras voler le mot dans ${Math.ceil((this.stealAt - Date.now()) / 1000)} s.`);
        this.know(pid);
        if (matches(text, [this.word])) { this._hit(pid); return this._checkAll(); }
        this.feed.push({ id: pid, text });
        if (this.feed.length > 40) this.feed.shift();
        return this.room.emitGameState();
      }
      case 'award': // mode Réunis : le dessinateur désigne celui qui a crié la bonne réponse
        if (!this.options.oral || this.phase !== 'DRAW' || !(mine || pid === this.room.hostId) || !this._guessers().includes(payload?.id) || !this._mayGuess(payload.id)) return;
        this._hit(payload.id);
        return this._reveal();
      case 'skip': // passer le mot, le dessinateur ou l'annonce
        if (this.phase === 'DRAW' && (mine || this.isHost(pid))) return this._reveal();
        if (this.phase === 'CHOOSE' && this.isHost(pid)) return this._next();
        if (this.phase === 'REVEAL' && this.isHost(pid)) return this._next();
        return;
      default:
    }
  }

  getPublicState() {
    const over = this.phase === 'GAME_OVER';
    return {
      phase: this.phase, options: this.options, serverNow: Date.now(), endsAt: this.endsAt, drawMs: this.drawMs || this.options.drawSec * 1000,
      turn: this.turn, turnsLeft: this.queue.length,
      drawerId: this.drawerId, nextId: this.queue[0] || null, stealAt: this.phase === 'DRAW' ? this.stealAt : null,
      key: this.key, opCount: this.ops.length,
      mask: this.phase === 'DRAW' && !this.options.oral ? this.mask() : null,
      letters: this.phase === 'DRAW' ? this.word.length : 0,
      word: this.phase === 'REVEAL' ? this.word : null,
      stolen: this.phase === 'REVEAL' ? this.stolen : null, // équipe qui a volé le mot
      foundIds: [...this.found.keys()], gains: this.phase === 'REVEAL' ? this.gains : {},
      feed: this.phase === 'DRAW' ? this.feed.slice(-12) : [],
      players: this.people(),
      ranking: this.ranking(),
      gallery: over ? this.gallery : [],
    };
  }

  /** La télé ne peut pas redemander le dessin : elle le reçoit en entier. */
  getScreenState() { return { ops: this.ops, key: this.key }; }

  getMasterState() { return this.phase === 'DRAW' ? { gmInfo: [{ label: 'Le mot', text: this.word }] } : {}; }

  getPrivateStateFor(pid) {
    const mine = pid === this.drawerId;
    return {
      choices: mine && this.phase === 'CHOOSE' ? this.choices.map((c) => ({ w: c.w, icon: c.icon })) : null,
      word: this.phase === 'DRAW' && (mine || this.found.has(pid)) ? this.word : null,
    };
  }
}
