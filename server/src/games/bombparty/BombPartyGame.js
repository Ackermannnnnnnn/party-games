import { BaseGame } from '../../core/BaseGame.js';
import { logger } from '../../utils/logger.js';
import { between, oneOf, yes } from '../kit/settings.js';
import { DIFFICULTIES, examplesFor, getDictionary, isValidWord, pickSyllable, wordKey } from './dictionary.js';

/**
 * BombParty (version française).
 *
 * Une bombe passe de joueur en joueur. Celui qui la tient doit taper un mot contenant la
 * syllabe affichée (ex. « ail » -> « travail »). Mot valide : la bombe passe au suivant avec
 * une nouvelle syllabe. La bombe a une mèche cachée qui continue de brûler d'un joueur à
 * l'autre : quand elle explose, celui qui la tient perd une vie. Dernier survivant = gagnant.
 *
 * Bonus : utiliser toutes les lettres de A à V (sauf K) dans ses mots rend une vie.
 *
 * Phases : COUNTDOWN (3 s pour se préparer) -> PLAYING -> GAME_OVER
 */
const PHASES = { COUNTDOWN: 'COUNTDOWN', PLAYING: 'PLAYING', GAME_OVER: 'GAME_OVER' };

const COUNTDOWN_MS = 3000;
/** Même si la mèche est presque consumée, chaque joueur a au moins ce temps pour répondre. */
const MIN_TURNS = [3, 5, 8];
const MAX_INPUT = 30;
const HISTORY_SIZE = 8;
/** Lettres à utiliser pour gagner une vie (comme le BombParty français : sans K, W, X, Y, Z). */
const BONUS_LETTERS = 'abcdefghijlmnopqrstuv'.split('');

/** Durée totale de la mèche (secondes), tirée au hasard dans l'intervalle. */
const FUSES = {
  court:  { label: 'Courte (7 à 14 s)',  min: 7,  max: 14 },
  normal: { label: 'Normale (10 à 22 s)', min: 10, max: 22 },
  long:   { label: 'Longue (15 à 32 s)', min: 15, max: 32 },
  xl:     { label: 'Très longue (25 à 50 s)', min: 25, max: 50 },
};

const SAID_MIN_MS = 700;

const DEFAULT_OPTIONS = { lives: 2, difficulty: 'normal', fuse: 'normal', minTurn: 5, promptLife: 2, minLen: 0, bonus: true, order: 'cercle', shrink: false, check: 'ecrit' };

const REASONS = {
  EMPTY: 'Tape un mot.',
  NO_SYLLABLE: 'Le mot ne contient pas la syllabe.',
  USED: 'Ce mot a déjà été utilisé.',
  SHORT: 'Mot trop court.',
  UNKNOWN: "Ce mot n'est pas dans le dictionnaire.",
};

export class BombPartyGame extends BaseGame {
  static id = 'bombparty';
  static label = 'BombParty';
  static minPlayers = 2;
  static maxPlayers = 14;
  static teams = { solo: true };
  static teamUnit = 'vies';
  static masterActions = ['accept', 'refuse'];
  static live = ['difficulty', 'fuse', 'minTurn', 'promptLife', 'minLen', 'bonus', 'order', 'shrink'];

  static getOptionsManifest() {
    return {
      defaults: DEFAULT_OPTIONS,
      limits: { lives: { min: 1, max: 8 } },
      difficulties: Object.entries(DIFFICULTIES).map(([id, d]) => ({ id, label: d.label })),
      fuses: Object.entries(FUSES).map(([id, f]) => ({ id, label: f.label })),
    };
  }

  static sanitize(raw) {
    const o = { ...DEFAULT_OPTIONS, ...(raw || {}) };
    return {
      lives: between(o.lives, 1, 8, DEFAULT_OPTIONS.lives),
      difficulty: DIFFICULTIES[o.difficulty] ? o.difficulty : DEFAULT_OPTIONS.difficulty,
      fuse: FUSES[o.fuse] ? o.fuse : DEFAULT_OPTIONS.fuse,
      minTurn: oneOf(o.minTurn, MIN_TURNS, DEFAULT_OPTIONS.minTurn),
      promptLife: between(o.promptLife, 1, 4, DEFAULT_OPTIONS.promptLife), // explosions sur une syllabe avant d'en changer
      minLen: oneOf(o.minLen, [0, 4, 5, 6, 7], DEFAULT_OPTIONS.minLen),
      bonus: yes(o.bonus, DEFAULT_OPTIONS.bonus),
      order: oneOf(o.order, ['cercle', 'hasard'], DEFAULT_OPTIONS.order),
      shrink: yes(o.shrink, DEFAULT_OPTIONS.shrink), // la mèche raccourcit au fil des explosions
      check: oneOf(o.check, ['ecrit', 'maitre', 'autres'], DEFAULT_OPTIONS.check), // qui valide un mot : le dictionnaire, le maître du jeu ou les autres
      oral: o.oral === true,           // mode Réunis : on dit le mot, il peut être refusé
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = BombPartyGame.sanitize(options);
    this.maxLives = Math.max(3, this.options.lives);
    this.round = 0;
    this._reset();
  }

  _reset() {
    this.order = [];
    this.stats = new Map();       // playerId -> { pseudo, avatar, lives, alive, left, words, longest, letters }
    this.holderId = null;
    this.syllable = null;
    this.syllableCount = 0;
    this.recentSyllables = [];
    this.failsOnSyllable = 0;
    this.booms = 0;
    this.used = new Set();
    this.lastSaid = null;         // mode Réunis : dernier mot dit { playerId, syllable, against }
    this.input = '';
    this.fuseEndsAt = 0;
    this.bombStartedAt = 0;
    this.turnStartedAt = 0;
    this.countdownEndsAt = 0;
    this.lastEvent = null;
    this.eventSeq = 0;
    this.history = [];
    this.eliminated = [];         // ordre d'élimination
    this.winnerId = null;
  }

  // ───────── Helpers ─────────
  _aliveIds() { return this.order.filter(id => this.stats.get(id).alive); }
  isSpectator(playerId) { return !this.stats.has(playerId); }

  /** Prochain joueur encore en vie après `fromId`, dans l'ordre du cercle (ou au hasard). */
  _nextAlive(fromId) {
    if (this.lineup) return this.nextFoe(fromId, this._aliveIds());
    if (this.options.order === 'hasard') {
      const others = this._aliveIds().filter((id) => id !== fromId);
      if (others.length) return this.pickRandom(others);
    }
    const n = this.order.length;
    const start = this.order.indexOf(fromId);
    for (let k = 1; k <= n; k++) {
      const id = this.order[(start + k) % n];
      if (this.stats.get(id).alive) return id;
    }
    return null;
  }

  _event(type, data = {}) {
    this.eventSeq += 1;
    this.lastEvent = { seq: this.eventSeq, type, at: Date.now(), ...data };
  }

  _newSyllable() {
    const { syllable, count } = pickSyllable(this.options.difficulty, this.recentSyllables);
    this.syllable = syllable;
    this.syllableCount = count;
    this.failsOnSyllable = 0;
    this.recentSyllables = [syllable, ...this.recentSyllables].slice(0, 20);
  }

  /** Programme l'explosion. */
  _armExplosion(at) {
    this.clearAllTimers();
    this.setTimer(Math.max(0, at - Date.now()), () => this._explode());
  }

  /** Nouvelle bombe : nouvelle mèche, d'une durée tirée au hasard. */
  _newBomb() {
    const { min, max } = FUSES[this.options.fuse];
    const now = Date.now();
    this.bombStartedAt = now;
    this.turnStartedAt = now;
    const k = this.options.shrink ? Math.max(0.45, 1 - 0.07 * this.booms) : 1;
    this.fuseEndsAt = now + (min + Math.random() * (max - min)) * 1000 * k;
    this._armExplosion(this.fuseEndsAt);
  }

  /** La bombe passe à `nextId` ; la mèche continue de brûler (avec un temps minimum de réponse). */
  _giveBombTo(nextId) {
    const now = Date.now();
    this.holderId = nextId;
    this.input = '';
    this.turnStartedAt = now;
    this._armExplosion(Math.max(this.fuseEndsAt, now + this.options.minTurn * 1000));
  }

  // ───────── Lifecycle ─────────
  start() {
    if (!this._startNewGame()) {
      this.room.broadcast('error', { code: 'NOT_ENOUGH_PLAYERS', message: `Min ${BombPartyGame.minPlayers} joueurs.` });
      this.room.endGame({ aborted: true });
    }
  }

  _startNewGame() {
    const ids = this.playerIds.filter(id => this.room.players.get(id)?.connected);
    if (ids.length < BombPartyGame.minPlayers) return false;
    getDictionary(); // chargé maintenant plutôt qu'au premier mot
    this.clearAllTimers();
    this._reset();
    this.round += 1;
    this.order = this.seating(ids);
    for (const id of ids) {
      const p = this.room.players.get(id);
      this.stats.set(id, {
        pseudo: p.pseudo, avatar: p.avatar,
        lives: this.options.lives, alive: true, left: false,
        words: 0, longest: '', letters: new Set(),
      });
    }
    this.countdownEndsAt = Date.now() + COUNTDOWN_MS;
    this.setPhase(PHASES.COUNTDOWN);
    this.setTimer(COUNTDOWN_MS, () => this._startPlaying());
    logger.info({ room: this.room.code, round: this.round, players: ids.length, options: this.options }, 'BombParty: new game');
    return true;
  }

  _startPlaying() {
    const alive = this._aliveIds();
    if (this.oneSideLeft(alive)) return this._finish();
    this.holderId = alive[0];
    this._newSyllable();
    this._newBomb();
    this.setPhase(PHASES.PLAYING);
  }

  _explode() {
    if (this.phase !== PHASES.PLAYING) return;
    const victimId = this.holderId;
    const victim = this.stats.get(victimId);
    victim.lives -= 1;
    if (victim.lives <= 0) {
      victim.lives = 0;
      victim.alive = false;
      this.eliminated.push(victimId);
    }
    this.lastSaid = null;
    const syllable = this.syllable;
    const gameOver = this.oneSideLeft(this._aliveIds());
    this.failsOnSyllable += 1;
    this.booms += 1;
    // Le joueur suivant garde la même syllabe tant qu'elle n'a pas assez explosé
    const syllableChanges = gameOver || this.failsOnSyllable >= this.options.promptLife;
    this._event('boom', {
      playerId: victimId,
      syllable,
      eliminated: !victim.alive,
      // Pas de solutions affichées si le suivant doit trouver un mot avec la même syllabe
      examples: syllableChanges ? examplesFor(syllable, 3, this.used) : [],
    });

    if (gameOver) return this._finish();

    if (syllableChanges) this._newSyllable();
    this.holderId = this._nextAlive(victimId);
    this.input = '';
    this._newBomb();
    this.room.emitGameState();
  }

  _finish() {
    this.clearAllTimers();
    const alive = this._aliveIds();
    this.winnerId = alive.length === 1 || this.lineup ? alive[0] || null : null;
    this.holderId = null;
    this.setPhase(PHASES.GAME_OVER);
  }

  teamBoard() { return this.lineup ? this.survivalBoard((id) => this.stats.get(id)?.lives || 0, this.eliminated) : null; }

  // ───────── Hooks room ─────────
  onPlayerJoinedMidGame() {
    this.room.emitGameState();   // spectateur jusqu'à la prochaine partie
  }

  /** Un joueur parti est éliminé ; si c'était son tour, la bombe passe au suivant. */
  onPlayerLeft(playerId) {
    const s = this.stats.get(playerId);
    if (!s || this.phase === PHASES.GAME_OVER) return;
    if (s.alive) {
      s.alive = false;
      s.lives = 0;
      this.eliminated.push(playerId);
    }
    s.left = true;
    if (this.oneSideLeft(this._aliveIds())) return this._finish();
    if (this.phase === PHASES.PLAYING && this.holderId === playerId) {
      this._giveBombTo(this._nextAlive(playerId));
    }
    this.room.emitGameState();
  }

  // ───────── Actions joueurs ─────────
  handleAction(playerId, type, payload) {
    if (['restart', 'endGame'].includes(type)) {
      if (!this.room.canLead(playerId)) return this._error(playerId, 'NOT_HOST', "Seul le maître du jeu peut faire ça.");
      return type === 'restart' ? this._onRestart(playerId) : this._onEndGame();
    }
    if (type === 'accept') return this._onAccept(playerId);
    if (type === 'refuse' && playerId === this.gm) return this._onRefuse(playerId);
    if (this.isSpectator(playerId)) {
      return this._error(playerId, 'SPECTATOR', 'Tu es spectateur, attends la prochaine partie.');
    }
    switch (type) {
      case 'typing':     return this._onTyping(playerId, payload);
      case 'said':       return this._onSaid(playerId);
      case 'refuse':     return this._onRefuse(playerId);
      case 'submitWord': return this._onSubmitWord(playerId, payload);
      default:           return this._error(playerId, 'UNKNOWN_ACTION', `Action inconnue: ${type}`);
    }
  }

  /** Ce que tape le joueur qui a la bombe est montré en direct aux autres. */
  _onTyping(playerId, payload) {
    if (this.phase !== PHASES.PLAYING || playerId !== this.holderId) return;
    const text = String(payload?.text ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_INPUT);
    if (text === this.input) return;
    this.input = text;
    this.room.emitGameState();
  }

  _onSubmitWord(playerId, payload) {
    if (this.phase !== PHASES.PLAYING || this.options.oral) return;
    if (playerId !== this.holderId) return this._error(playerId, 'NOT_YOUR_TURN', "Ce n'est pas ton tour.");
    const word = String(payload?.word ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_INPUT).toLowerCase();
    const key = wordKey(word);

    let reason = null;
    if (!key) reason = 'EMPTY';
    else if (!key.includes(this.syllable)) reason = 'NO_SYLLABLE';
    else if (key.length < this.options.minLen) reason = 'SHORT';
    else if (this.used.has(key)) reason = 'USED';
    else if (!isValidWord(key)) reason = 'UNKNOWN';

    if (reason) {
      this._event('fail', { playerId, word, reason, message: reason === 'SHORT' ? `Il faut au moins ${this.options.minLen} lettres.` : REASONS[reason] });
      this.room.emitGameState();
      return;
    }

    this._accept(playerId, word, key);
  }

  /** Le maître du jeu connaît ce mot, le dictionnaire non : il l'accepte, tant que la bombe n'a pas bougé. */
  _onAccept(playerId) {
    const e = this.lastEvent;
    if (playerId !== this.gm || this.phase !== PHASES.PLAYING || e?.type !== 'fail' || e.reason !== 'UNKNOWN' || e.playerId !== this.holderId) return;
    this._accept(e.playerId, e.word, wordKey(e.word));
  }

  _accept(playerId, word, key) {
    const s = this.stats.get(playerId);
    this.used.add(key);
    s.words += 1;
    if (wordKey(word).length > wordKey(s.longest).length) s.longest = word;
    if (this.options.bonus) for (const ch of key) if (BONUS_LETTERS.includes(ch)) s.letters.add(ch);
    let bonus = false;
    if (s.letters.size === BONUS_LETTERS.length) {
      s.letters = new Set();
      if (s.lives < this.maxLives) { s.lives += 1; bonus = true; }
    }
    this.history = [{ playerId, word, syllable: this.syllable }, ...this.history].slice(0, HISTORY_SIZE);
    this._event(bonus ? 'bonus' : 'ok', { playerId, word, syllable: this.syllable });

    this._newSyllable();
    this._giveBombTo(this._nextAlive(playerId));
    this.room.emitGameState();
  }

  /** Mode Réunis : le mot a été dit à voix haute, la bombe passe. */
  _onSaid(playerId) {
    if (!this.options.oral || this.phase !== PHASES.PLAYING || playerId !== this.holderId) return;
    const now = Date.now();
    if (now - this.turnStartedAt < SAID_MIN_MS) return; // double appui
    this.stats.get(playerId).words += 1;
    this.lastSaid = { playerId, syllable: this.syllable, count: this.syllableCount, against: new Set(), at: now };
    this._event('ok', { playerId, word: '', syllable: this.syllable });
    this._newSyllable();
    this._giveBombTo(this._nextAlive(playerId));
    this.room.emitGameState();
  }

  _refusalsNeeded() {
    if (this._judge()) return 1;
    const voters = this.order.filter((id) => id !== this.lastSaid?.playerId && this.room.players.get(id)?.connected).length;
    return Math.max(1, Math.ceil(voters / 2));
  }

  /** Un mot dit à voix haute : le maître du jeu tranche s'il y en a un, sinon les autres joueurs votent. */
  _judge() { return this.options.check === 'maitre' ? this.gm || (this.stats.has(this.room.hostId) && this.lastSaid?.playerId !== this.room.hostId ? this.room.hostId : null) : null; }

  /** La moitié des autres refuse le mot : la bombe revient à celui qui l'a dit, avec la même syllabe. */
  _onRefuse(playerId) {
    const s = this.lastSaid;
    if (!this.options.oral || this.phase !== PHASES.PLAYING || !s || playerId === s.playerId) return;
    const judge = this._judge(); if (judge ? playerId !== judge : !this.stats.has(playerId)) return;
    if (!this.stats.get(s.playerId)?.alive) return;
    s.against.add(playerId);
    if (s.against.size >= this._refusalsNeeded()) {
      this.lastSaid = null;
      this.stats.get(s.playerId).words -= 1;
      this._event('fail', { playerId: s.playerId, word: '', reason: 'REFUSED', message: judge ? 'Mot refusé par le maître du jeu.' : 'Mot refusé par les autres.' });
      this.syllable = s.syllable;
      this.syllableCount = s.count;
      this._giveBombTo(s.playerId);
    }
    this.room.emitGameState();
  }

  _onRestart(playerId) {
    if (this.phase !== PHASES.GAME_OVER) return this._error(playerId, 'BAD_PHASE');
    if (!this._startNewGame()) {
      return this._error(playerId, 'NOT_ENOUGH_PLAYERS', `Il faut au moins ${BombPartyGame.minPlayers} joueurs connectés.`);
    }
  }

  _onEndGame() {
    this.cleanup();
    this.room.endGame({ game: 'bombparty', rounds: this.round });
  }

  // ───────── States ─────────
  getPublicState() {
    const players = this.order.map(id => {
      const s = this.stats.get(id);
      return {
        id,
        pseudo: s.pseudo,
        avatar: s.avatar,
        lives: s.lives,
        alive: s.alive,
        left: s.left,
        words: s.words,
        letters: [...s.letters],
      };
    });
    const base = {
      phase: this.phase,
      round: this.round,
      players,
      maxLives: this.maxLives,
      bonusLetters: this.options.bonus && !this.options.oral ? BONUS_LETTERS : [],
      options: this.options,
      lastEvent: this.lastEvent,
      history: this.history,
      usedCount: this.used.size,
    };

    if (this.phase === PHASES.COUNTDOWN) return { ...base, countdownEndsAt: this.countdownEndsAt };

    if (this.phase === PHASES.PLAYING) {
      return {
        ...base,
        holderId: this.holderId,
        syllable: this.syllable,
        syllableCount: this.syllableCount,
        input: this.input,
        lastSaid: this.lastSaid ? { playerId: this.lastSaid.playerId, syllable: this.lastSaid.syllable, against: [...this.lastSaid.against], needed: this._refusalsNeeded(), judge: this._judge() } : null,
        bombStartedAt: this.bombStartedAt,   // pour l'animation ; la fin de la mèche reste secrète
        turnStartedAt: this.turnStartedAt,
      };
    }

    // GAME_OVER : classement (gagnant, puis les derniers éliminés en premier)
    const ranking = [
      ...this._aliveIds(),
      ...[...this.eliminated].reverse(),
    ].map((id, i) => {
      const s = this.stats.get(id);
      return { id, rank: i + 1, pseudo: s.pseudo, avatar: s.avatar, words: s.words, longest: s.longest, left: s.left };
    });
    return { ...base, winnerId: this.winnerId, ranking };
  }

  getPrivateStateFor(playerId) {
    return this.isSpectator(playerId) ? { spectator: true } : {};
  }

  _error(playerId, code, message) {
    this.room.emitToPlayer(playerId, 'error', { code, message: message || code });
  }
}
