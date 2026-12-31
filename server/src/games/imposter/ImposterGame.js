import { BaseGame } from '../../core/BaseGame.js';
import { pickPair, isValidTheme, listThemes, THEMES } from './themes.js';
import { sameWord } from './wordRules.js';
import { logger } from '../../utils/logger.js';
import { between, oneOf } from '../kit/settings.js';

/**
 * Phases :
 *   REVEAL         -> chacun voit son mot pendant N sec -> DESCRIBE
 *   DESCRIBE       -> tour par tour, un mot par joueur ; quand tous ont parlé -> ROUND_END
 *   ROUND_END      -> hôte choisit : "encore un tour de mots" ou "passer au vote"
 *   VOTE           -> tout le monde vote ; timeout configurable
 *   MR_WHITE_GUESS -> seulement si Mr White est éliminé : il tente de deviner le mot
 *   RESULTS        -> fin de la partie : rôles, mots et gagnant ; l'hôte relance ou revient au lobby
 *
 * Une partie = un seul vote. Après le vote on révèle toujours les rôles.
 * Les points s'additionnent de partie en partie (classement affiché aux résultats) :
 *   +1 par vote juste · civils gagnants +2 · imposteurs gagnants +3 · Mr White qui devine +5.
 *   - Sans Mr White : 1 vote par joueur ("qui est l'imposteur ?").
 *   - Avec Mr White : 2 votes par joueur (imposteur + Mr White), donc jusqu'à 2 éliminés.
 * Les civils gagnent si chaque vote élimine un méchant. Égalité ou civil éliminé
 * -> les imposteurs gagnent. Mr White éliminé peut gagner seul en devinant le mot.
 */
const PHASES = {
  REVEAL: 'REVEAL',
  DESCRIBE: 'DESCRIBE',
  ROUND_END: 'ROUND_END',
  VOTE: 'VOTE',
  MR_WHITE_GUESS: 'MR_WHITE_GUESS',
  RESULTS: 'RESULTS',
};

/** Révélation du mot : on attend que chacun ait vu son mot (« Prêt »), au plus ce délai. */
const REVEAL_ALL_READY_MS = 1200;
const MR_WHITE_GUESS_DURATION_MS = 45_000;
/** Mr White s'ajoute aux imposteurs : il faut 1 imposteur + Mr White + 2 civils. */
const MR_WHITE_MIN_PLAYERS = 4;
/** Marqueur affiché quand un joueur a été passé (timeout ou skip de l'hôte). */
const SKIPPED = '—';
/** Marqueur d'un indice donné à voix haute (mode oral). */
const SPOKEN = '🗣️';
const LEVELS = ['facile', 'mixte', 'difficile'];
const CLUE_MODES = ['ecrit', 'oral'];
const POINTS = { goodVote: 1, civilWin: 2, imposterWin: 3, mrWhiteGuess: 5 };

const DEFAULT_OPTIONS = {
  themes: [],             // thèmes choisis ([] = tous)
  level: 'mixte',         // facile | mixte | difficile
  imposterCount: 1,
  imposterKnows: false,   // l'imposteur sait qu'il est imposteur ?
  voteDurationSec: 60,
  turnDurationSec: 0,     // 0 = pas de timer par tour
  mrWhiteEnabled: false,  // Si true : un joueur EN PLUS des imposteurs est "Mr White" (sans mot)
  clueMode: 'ecrit',      // ecrit : on tape son indice · oral : on le dit à voix haute
  showTheme: true,        // le thème du mot est affiché à tout le monde
  revealSec: 25,          // temps pour lire son mot
  clueRounds: 0,          // tours d'indices avant le vote ; 0 = on décide après chaque tour
  tie: 'imposteur',       // égalité au vote : l'imposteur s'en sort, ou on revote une fois
};

/** Joueur le plus voté d'un décompte. `id` vaut null s'il y a égalité ou aucun vote. */
function topOf(tally) {
  let best = 0;
  let ids = [];
  for (const [id, count] of tally) {
    if (count > best) { best = count; ids = [id]; }
    else if (count === best) ids.push(id);
  }
  return { id: ids.length === 1 ? ids[0] : null, tied: ids.length > 1 };
}

export class ImposterGame extends BaseGame {
  static id = 'imposter';
  static live = ['themes', 'level', 'imposterCount', 'mrWhiteEnabled', 'voteDurationSec', 'turnDurationSec', 'revealSec', 'clueRounds', 'tie'];
  static label = "Jeu de l'imposteur";
  static minPlayers = 3;
  static maxPlayers = 12;

  /** Pour exposer la conf au client (lobby). */
  static getOptionsManifest() {
    return {
      themes: listThemes(),
      levels: LEVELS,
      clueModes: CLUE_MODES,
      points: POINTS,
      defaults: DEFAULT_OPTIONS,
      limits: {
        imposterCount: { min: 1, max: 3 },
        voteDurationSec: { min: 20, max: 180 },
        turnDurationSec: { min: 0, max: 120 },
        mrWhiteMinPlayers: MR_WHITE_MIN_PLAYERS,
      },
    };
  }

  constructor(room, options = {}) {
    super(room, options);

    this.options = this._sanitizeOptions(options);

    this.round = 0;
    this.imposterIds = new Set();   // imposteurs "classiques" (ils ont un mot)
    this.imposterCount = 1;         // nombre effectif pour la partie en cours
    this.mrWhiteActive = false;     // Mr White réellement en jeu (option cochée + assez de joueurs)
    this.mrWhiteId = null;          // Mr White : un joueur EN PLUS des imposteurs, sans mot
    this.mrWhiteGuess = null;       // sa réponse à la phase MR_WHITE_GUESS
    this.guessEndsAt = null;
    this.civilWord = null;
    this.imposterWord = null;
    this.pairThemeId = null;
    this.recentPairs = [];          // paires déjà jouées dans cette room (pas de répétition)
    this.readyIds = new Set();      // joueurs qui ont vu leur mot (phase REVEAL)
    this.scores = new Map();        // points cumulés sur toutes les parties

    this.descriptions = new Map();  // playerId -> [mot1, mot2, ...]
    // Joueurs qui ont cliqué "je ne connais pas ce mot" pendant le REVEAL
    this.dontKnowIds = new Set();
    this.speakingOrder = [];        // les participants de la partie, dans l'ordre de parole
    this.snapshot = new Map();      // playerId -> { pseudo, avatar } (pour afficher ceux qui sont partis)
    this.currentSpeakerIdx = 0;
    this.speakingRound = 0;
    this.turnEndsAt = null;         // timestamp si timer de tour actif

    this.votes = new Map();         // voterId -> { imposter, mrWhite }
    this.voteEndsAt = null;
    this.voteOutcome = null;
    this.eliminatedIds = new Set(); // rempli à la résolution du vote

    this.lastResult = null;
  }

  _sanitizeOptions(raw) {
    const o = { ...DEFAULT_OPTIONS, ...(raw || {}) };
    // Ancien format : un seul thème `theme`
    let themes = Array.isArray(o.themes) ? o.themes : [];
    if (!themes.length && typeof raw?.theme === 'string' && raw.theme !== 'random') themes = [raw.theme];
    o.themes = [...new Set(themes.filter((t) => isValidTheme(t)))];
    delete o.theme;
    if (!LEVELS.includes(o.level)) o.level = 'mixte';
    if (!CLUE_MODES.includes(o.clueMode)) o.clueMode = 'ecrit';
    o.imposterCount   = Math.max(1, Math.min(3, parseInt(o.imposterCount, 10) || 1));
    o.imposterKnows   = o.imposterKnows === true;
    o.voteDurationSec = Math.max(20, Math.min(180, parseInt(o.voteDurationSec, 10) || 60));
    o.turnDurationSec = Math.max(0, Math.min(120, parseInt(o.turnDurationSec, 10) || 0));
    o.mrWhiteEnabled  = !!o.mrWhiteEnabled;
    o.showTheme       = o.showTheme !== false;
    o.revealSec       = oneOf(o.revealSec, [15, 25, 40, 60], 25);
    o.clueRounds      = between(o.clueRounds, 0, 4, 0);
    o.tie             = o.tie === 'revote' ? 'revote' : 'imposteur';
    return o;
  }

  _drawPair() {
    const pair = pickPair({ themes: this.options.themes, level: this.options.level, recent: this.recentPairs });
    this.civilWord = pair.civil;
    this.imposterWord = pair.imposter;
    this.pairThemeId = pair.themeId;
    this.recentPairs = [pair.id, ...this.recentPairs.filter((x) => x !== pair.id)].slice(0, 120);
  }

  _startReveal() {
    this.readyIds.clear();
    this.revealEndsAt = Date.now() + this.options.revealSec * 1000;
    this.setPhase(PHASES.REVEAL);
    this.setTimer(this.options.revealSec * 1000, () => {
      if (this.phase === PHASES.REVEAL) this._startSpeakingRound();
    });
  }

  /** Nombre de « je ne connais pas » pour changer de mot : 2, ou un tiers des joueurs dans les grands groupes. */
  _dontKnowThreshold() {
    return Math.max(2, Math.ceil(this._activeIds().length / 3));
  }

  // ───────── Helpers ─────────
  _inRoom(id) { return this.room.players.has(id); }
  _isBad(id) { return this.imposterIds.has(id) || id === this.mrWhiteId; }
  /** Participants de la partie qui sont encore dans la room. */
  _activeIds() { return this.speakingOrder.filter(id => this._inRoom(id)); }
  _roleOf(id) {
    if (id === this.mrWhiteId) return 'mr_white';
    return this.imposterIds.has(id) ? 'imposter' : 'civil';
  }
  /** Mot secret du joueur (null pour Mr White). */
  _wordOf(id) {
    if (id === this.mrWhiteId) return null;
    return this.imposterIds.has(id) ? this.imposterWord : this.civilWord;
  }

  // ───────── Lifecycle ─────────
  start() {
    if (!this._startNewMatch()) {
      this.room.broadcast('error', { code: 'NOT_ENOUGH_PLAYERS', message: `Min ${ImposterGame.minPlayers} joueurs.` });
      this.room.endGame({ aborted: true });
    }
  }

  /** Lance une partie (nouveaux mots, nouveaux rôles). Renvoie false s'il n'y a pas assez de joueurs. */
  _startNewMatch() {
    // Participants = joueurs connectés. Ceux qui arrivent ensuite sont spectateurs jusqu'à la prochaine partie.
    const ids = this.playerIds.filter(id => this.room.players.get(id)?.connected);
    if (ids.length < ImposterGame.minPlayers) return false;

    this.clearAllTimers();
    this.round += 1;
    this.descriptions.clear();
    this.dontKnowIds.clear();
    this.votes.clear();
    this.voteEndsAt = null;
    this.voteOutcome = null;
    this.eliminatedIds = new Set();
    this.mrWhiteGuess = null;
    this.guessEndsAt = null;
    this.lastResult = null;
    this.speakingRound = 0;
    this.revoted = false;
    this.currentSpeakerIdx = 0;
    this.turnEndsAt = null;
    for (const id of ids) if (!this.scores.has(id)) this.scores.set(id, 0);

    this.snapshot = new Map(ids.map(id => {
      const p = this.room.players.get(id);
      return [id, { pseudo: p.pseudo, avatar: p.avatar }];
    }));

    // Rôles : N imposteurs + (option) Mr White en plus, en gardant toujours au moins 2 civils.
    this.mrWhiteActive = this.options.mrWhiteEnabled && ids.length >= MR_WHITE_MIN_PLAYERS;
    const maxImposters = Math.max(1, ids.length - 2 - (this.mrWhiteActive ? 1 : 0));
    this.imposterCount = Math.min(this.options.imposterCount, maxImposters);
    const drawn = this.shuffle(ids);
    this.imposterIds = new Set(drawn.slice(0, this.imposterCount));
    this.mrWhiteId = this.mrWhiteActive ? drawn[this.imposterCount] : null;

    // Ordre de parole : Mr White ne commence jamais (il n'a aucun indice pour bluffer).
    const order = this.shuffle(ids);
    if (this.mrWhiteId && order[0] === this.mrWhiteId) {
      const j = 1 + Math.floor(Math.random() * (order.length - 1));
      [order[0], order[j]] = [order[j], order[0]];
    }
    this.speakingOrder = order;

    this._drawPair();

    logger.info({
      room: this.room.code,
      round: this.round,
      theme: this.pairThemeId,
      imposters: [...this.imposterIds],
      mrWhite: this.mrWhiteId,
    }, 'New match');

    this._startReveal();
    return true;
  }

  _startSpeakingRound() {
    this.clearAllTimers();
    this.revealEndsAt = null;
    this.speakingRound += 1;
    this.currentSpeakerIdx = 0;
    if (!this._isCurrentSpeakerActionable()) {
      this._advanceSpeaker(false);
    }
    if (this.currentSpeakerIdx >= this.speakingOrder.length) return this._roundEnd();
    this._armTurnTimer();
    this.setPhase(PHASES.DESCRIBE);
  }

  _armTurnTimer() {
    this.turnEndsAt = null;
    if (this.options.turnDurationSec > 0) {
      this.turnEndsAt = Date.now() + this.options.turnDurationSec * 1000;
      this.setTimer(this.options.turnDurationSec * 1000, () => {
        // Timeout : auto-skip
        if (this.phase !== PHASES.DESCRIBE) return;
        this._markSkipped(this.speakingOrder[this.currentSpeakerIdx]);
        this._advanceSpeaker();
      });
    }
  }

  _markSkipped(id) {
    if (!id) return;
    const list = this.descriptions.get(id) || [];
    list.push(SKIPPED);
    this.descriptions.set(id, list);
  }

  _isCurrentSpeakerActionable() {
    const id = this.speakingOrder[this.currentSpeakerIdx];
    if (!id) return false;
    const p = this.room.players.get(id);
    return !!(p && p.connected);
  }

  _advanceSpeaker(emitState = true) {
    this.clearAllTimers();
    while (true) {
      this.currentSpeakerIdx += 1;
      if (this.currentSpeakerIdx >= this.speakingOrder.length) {
        this.turnEndsAt = null;
        return this._roundEnd();
      }
      if (this._isCurrentSpeakerActionable()) {
        this._armTurnTimer();
        if (emitState) this.room.emitGameState();
        return;
      }
    }
  }

  /** Tous ont parlé : au vote si le nombre de tours prévu est atteint, sinon on enchaîne (ou on demande). */
  _roundEnd() {
    const n = this.options.clueRounds;
    if (!n || !this._requiredVoterIds().length) return this.setPhase(PHASES.ROUND_END);
    return this.speakingRound >= n ? this._startVotePhase() : this._startSpeakingRound();
  }

  /** Vrai si le joueur est spectateur (a rejoint en cours, pas dans la partie). */
  isSpectator(playerId) {
    return !this.speakingOrder.includes(playerId);
  }

  /** Hook appele par Room.addPlayer si une partie est en cours. */
  onPlayerJoinedMidGame(playerId) {
    // Le joueur est automatiquement spectateur (pas dans speakingOrder).
    // Au prochain _startNewMatch, il sera inclus.
    this.room.emitGameState();
  }

  /**
   * Hook appelé quand un joueur quitte définitivement la room (bouton quitter,
   * ou déconnexion non rétablie). La partie continue sans lui, sans rien bloquer.
   */
  onPlayerLeft(playerId) {
    if (this.isSpectator(playerId)) return;
    if (this.phase === PHASES.RESULTS) return;

    if (this.phase === PHASES.MR_WHITE_GUESS) {
      // Mr White est parti avant de deviner : on conclut sans réponse.
      if (playerId === this.mrWhiteId) this._finishMatch();
      return;
    }

    // Ses votes, et les votes qui le visaient, ne comptent plus (ces joueurs peuvent revoter).
    this.dontKnowIds.delete(playerId);
    this.votes.delete(playerId);
    for (const [voterId, v] of this.votes) {
      if (v.imposter === playerId || v.mrWhite === playerId) this.votes.delete(voterId);
    }

    // La partie n'a plus de sens s'il reste trop peu de monde ou plus aucun camp.
    const active = this._activeIds();
    const bad = active.filter(id => this._isBad(id)).length;
    if (active.length < ImposterGame.minPlayers || bad === 0 || bad === active.length) {
      this._finishMatch({ aborted: true });
      return;
    }

    if (this.phase === PHASES.REVEAL) { this._checkAllReady(); return this.room.emitGameState(); }
    if (this.phase === PHASES.DESCRIBE && this.speakingOrder[this.currentSpeakerIdx] === playerId) {
      this._advanceSpeaker();
      return;
    }
    this.room.emitGameState();
    if (this.phase === PHASES.VOTE) this._checkVoteComplete();
  }

  // ───────── Actions joueurs ─────────
  handleAction(playerId, type, payload) {
    // Spectateurs (rejoint en cours) : aucune action en jeu, sauf actions host
    const hostOnly = ['spoke', 'skipSpeaker', 'nextSpeakingRound', 'startVote', 'nextMatch', 'endGame', 'resetScores'];
    if (this.isSpectator(playerId) && !hostOnly.includes(type)) {
      return this._error(playerId, 'SPECTATOR', 'Tu es spectateur, attends la prochaine partie.');
    }

    switch (type) {
      case 'ready':              return this._onReady(playerId);
      case 'spoke':              return this._onSpoke(playerId, payload);
      case 'resetScores':        return this._onResetScores(playerId);
      case 'submitWord':         return this._onSubmitWord(playerId, payload);
      case 'dontKnowWord':       return this._onDontKnowWord(playerId);
      case 'skipSpeaker':        return this._onSkipSpeaker(playerId);
      case 'nextSpeakingRound':  return this._onNextSpeakingRound(playerId);
      case 'startVote':          return this._onStartVote(playerId);
      case 'castVote':           return this._onVote(playerId, payload);
      case 'mrWhiteGuess':       return this._onMrWhiteGuess(playerId, payload);
      case 'nextMatch':          return this._onNextMatch(playerId);
      case 'endGame':            return this._onEndGame(playerId);
      default:
        return this._error(playerId, 'UNKNOWN_ACTION', `Action inconnue: ${type}`);
    }
  }

  _onReady(playerId) {
    if (this.phase !== PHASES.REVEAL) return;
    this.readyIds.add(playerId);
    this._checkAllReady();
    this.room.emitGameState();
  }

  onPresence() { if (this.phase === PHASES.REVEAL) this._checkAllReady(); else this._checkVoteComplete(); }

  _checkAllReady() {
    const waiting = this._activeIds().filter((id) => this.room.players.get(id)?.connected && !this.readyIds.has(id));
    if (waiting.length === 0) {
      this.clearAllTimers();
      this.setTimer(REVEAL_ALL_READY_MS, () => { if (this.phase === PHASES.REVEAL) this._startSpeakingRound(); });
    }
  }

  /** Mode oral : le joueur a dit son indice à voix haute (ou l'hôte valide pour lui). */
  _onSpoke(playerId, payload) {
    if (this.phase !== PHASES.DESCRIBE || this.options.clueMode !== 'oral') return;
    const current = this.speakingOrder[this.currentSpeakerIdx];
    if (playerId !== current && !this.room.canLead(playerId)) return this._error(playerId, 'NOT_YOUR_TURN', "Ce n'est pas ton tour.");
    const list = this.descriptions.get(current) || [];
    // noté ou non : ce qui est écrit se relit au moment du vote
    list.push(String(payload?.text || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30) || SPOKEN);
    this.descriptions.set(current, list);
    this._advanceSpeaker();
  }

  _onResetScores(playerId) {
    if (!this.room.canLead(playerId)) return this._error(playerId, 'NOT_HOST');
    for (const id of this.scores.keys()) this.scores.set(id, 0);
    this.room.emitGameState();
  }

  _onSubmitWord(playerId, payload) {
    if (this.phase !== PHASES.DESCRIBE) return this._error(playerId, 'BAD_PHASE');
    if (this.options.clueMode === 'oral') return this._onSpoke(playerId, payload);
    const currentSpeakerId = this.speakingOrder[this.currentSpeakerIdx];
    if (playerId !== currentSpeakerId) return this._error(playerId, 'NOT_YOUR_TURN', "Ce n'est pas ton tour.");

    const text = String(payload?.text || '').trim().slice(0, 30);
    if (!text) return this._error(playerId, 'EMPTY_WORD', 'Donne un mot.');

    // Interdit : donner son propre mot secret.
    const ownWord = this._wordOf(playerId);
    if (ownWord && sameWord(text, ownWord)) {
      return this._error(playerId, 'OWN_WORD', 'Tu ne peux pas donner ton propre mot.');
    }
    // Interdit : un mot déjà donné par quelqu'un (soi-même compris) dans cette partie.
    for (const words of this.descriptions.values()) {
      if (words.some(w => w !== SKIPPED && w !== SPOKEN && sameWord(w, text))) {
        return this._error(playerId, 'WORD_TAKEN', 'Ce mot a déjà été donné, trouves-en un autre.');
      }
    }

    const list = this.descriptions.get(playerId) || [];
    list.push(text);
    this.descriptions.set(playerId, list);

    this._advanceSpeaker();
  }

  /**
   * Pendant le REVEAL, un joueur peut dire "je ne connais pas ce mot".
   * Si >= 2 joueurs cliquent, on tire un nouveau mot et on reset le timer.
   */
  _onDontKnowWord(playerId) {
    if (this.phase !== PHASES.REVEAL) return this._error(playerId, 'BAD_PHASE', 'Tu peux le dire seulement pendant la révélation.');
    if (this.dontKnowIds.has(playerId)) return; // déjà voté, no-op
    this.dontKnowIds.add(playerId);

    if (this.dontKnowIds.size >= this._dontKnowThreshold()) {
      // Reroll : nouveau mot, chacun doit le revoir
      this._drawPair();
      this.dontKnowIds.clear();
      this.clearAllTimers();
      this.room.broadcast('game:event', { type: 'wordRerolled' });
      this._startReveal();
    } else {
      this.room.emitGameState();
    }
  }

  _onSkipSpeaker(playerId) {
    if (!this.room.canLead(playerId)) return this._error(playerId, 'NOT_HOST');
    if (this.phase !== PHASES.DESCRIBE) return this._error(playerId, 'BAD_PHASE');
    this._markSkipped(this.speakingOrder[this.currentSpeakerIdx]);
    this._advanceSpeaker();
  }

  _onNextSpeakingRound(playerId) {
    if (!this.room.canLead(playerId)) return this._error(playerId, 'NOT_HOST');
    if (this.phase !== PHASES.ROUND_END) return this._error(playerId, 'BAD_PHASE');
    this._startSpeakingRound();
  }

  _onStartVote(playerId) {
    if (!this.room.canLead(playerId)) return this._error(playerId, 'NOT_HOST');
    if (this.phase !== PHASES.ROUND_END) return this._error(playerId, 'BAD_PHASE');
    this._startVotePhase();
  }

  // ───────── Vote ─────────
  _startVotePhase() {
    this.clearAllTimers();
    this.votes.clear();
    this.voteEndsAt = Date.now() + this.options.voteDurationSec * 1000;
    this.setPhase(PHASES.VOTE);
    this.setTimer(this.options.voteDurationSec * 1000, () => {
      if (this.phase === PHASES.VOTE) this._resolveVote();
    });
  }

  /**
   * Joueurs dont on attend le vote : les participants encore présents ET connectés.
   * Les spectateurs et ceux qui sont partis ne bloquent donc jamais le vote.
   */
  _requiredVoterIds() {
    return this.speakingOrder.filter(id => this.room.players.get(id)?.connected);
  }

  _voteTargetError(voterId, targetId) {
    if (!this.speakingOrder.includes(targetId) || !this._inRoom(targetId)) return 'BAD_TARGET';
    if (targetId === voterId) return 'CANNOT_VOTE_SELF';
    return null;
  }

  _onVote(playerId, payload) {
    if (this.phase !== PHASES.VOTE) return this._error(playerId, 'BAD_PHASE');

    const imposter = String(payload?.targetId || '');
    let err = this._voteTargetError(playerId, imposter);
    if (err) return this._error(playerId, err, 'Vote invalide.');

    let mrWhite = null;
    if (this.mrWhiteActive) {
      // Double vote : un suspect "imposteur" ET un suspect "Mr White", forcément différents.
      mrWhite = String(payload?.mrWhiteTargetId || '');
      err = this._voteTargetError(playerId, mrWhite);
      if (err) return this._error(playerId, err, 'Choisis aussi qui est Mr White.');
      if (mrWhite === imposter) {
        return this._error(playerId, 'SAME_TARGET', 'Choisis deux joueurs différents.');
      }
    }

    this.votes.set(playerId, { imposter, mrWhite });
    this.room.broadcast('game:event', { type: 'voteCast', payload: { voterId: playerId } });
    this.room.emitGameState();
    this._checkVoteComplete();
  }

  _checkVoteComplete() {
    if (this.phase !== PHASES.VOTE) return;
    const required = this._requiredVoterIds();
    if (required.length > 0 && required.every(id => this.votes.has(id))) {
      this._resolveVote();
    }
  }

  _resolveVote() {
    this.clearAllTimers();
    this.voteEndsAt = null;

    const tallyImp = new Map();
    const tallyMW = new Map();
    for (const v of this.votes.values()) {
      if (v.imposter) tallyImp.set(v.imposter, (tallyImp.get(v.imposter) || 0) + 1);
      if (v.mrWhite)  tallyMW.set(v.mrWhite, (tallyMW.get(v.mrWhite) || 0) + 1);
    }
    const imp = topOf(tallyImp);
    const mw = this.mrWhiteActive ? topOf(tallyMW) : { id: null, tied: false };
    if (this.options.tie === 'revote' && !this.revoted && imp.tied) {
      this.revoted = true;
      this.room.broadcast('room:notice', { code: 'REVOTE', message: 'Égalité : on revote, une dernière fois.' });
      return this._startVotePhase();
    }
    this.voteOutcome = { tallyImp, tallyMW, imp, mw };
    // Le plus voté de chaque décompte est éliminé (personne en cas d'égalité).
    this.eliminatedIds = new Set([imp.id, mw.id].filter(Boolean));

    // Si Mr White vient d'être éliminé → il a une chance de deviner le mot
    if (this.mrWhiteId && this.eliminatedIds.has(this.mrWhiteId) && this._inRoom(this.mrWhiteId)) {
      this.mrWhiteGuess = null;
      this.guessEndsAt = Date.now() + MR_WHITE_GUESS_DURATION_MS;
      this.setPhase(PHASES.MR_WHITE_GUESS);
      this.setTimer(MR_WHITE_GUESS_DURATION_MS, () => {
        if (this.phase === PHASES.MR_WHITE_GUESS) this._finishMatch();
      });
      return;
    }

    this._finishMatch();
  }

  /** Mr White soumet sa réponse pour deviner le mot des civils. */
  _onMrWhiteGuess(playerId, payload) {
    if (this.phase !== PHASES.MR_WHITE_GUESS) return this._error(playerId, 'BAD_PHASE');
    if (playerId !== this.mrWhiteId) return this._error(playerId, 'NOT_MR_WHITE');
    this.mrWhiteGuess = String(payload?.guess || '').trim().slice(0, 60);
    this._finishMatch();
  }

  /**
   * Termine la partie : calcule le gagnant et passe en RESULTS avec tous les rôles.
   * `aborted` = partie interrompue parce qu'un joueur indispensable est parti.
   */
  _finishMatch({ aborted = false } = {}) {
    this.clearAllTimers();
    this.voteEndsAt = null;
    this.guessEndsAt = null;
    if (aborted) this.eliminatedIds = new Set();

    const o = this.voteOutcome;
    const eliminated = [...this.eliminatedIds];
    const mrWhiteEliminated = !!this.mrWhiteId && this.eliminatedIds.has(this.mrWhiteId);
    const guessCorrect = mrWhiteEliminated && sameWord(this.mrWhiteGuess, this.civilWord);

    let winner = null;
    let reason = 'PLAYER_LEFT';
    if (!aborted) {
      // Il faut éliminer un méchant par vote (1 vote sans Mr White, 2 avec).
      const activeBad = this._activeIds().filter(id => this._isBad(id)).length;
      const expected = Math.max(1, Math.min(this.mrWhiteActive ? 2 : 1, activeBad));
      const badFound = eliminated.filter(id => this._isBad(id)).length;
      const civilHit = eliminated.some(id => !this._isBad(id));

      if (guessCorrect) {
        winner = 'mr_white';            // Mr White devine le mot : il gagne SEUL
        reason = 'MR_WHITE_GUESSED';
      } else if (!civilHit && badFound >= expected) {
        winner = 'civils';
        reason = 'ALL_FOUND';
      } else {
        winner = 'imposter';
        reason = civilHit ? 'CIVIL_ELIMINATED'
               : (o?.imp.tied || o?.mw.tied) ? 'TIE'
               : eliminated.length === 0 ? 'NO_VOTE'
               : 'PARTIAL';
      }
    }

    // Points de la partie
    const gained = new Map(this.speakingOrder.map((id) => [id, 0]));
    const add = (id, n) => { if (gained.has(id)) gained.set(id, gained.get(id) + n); };
    if (!aborted) {
      for (const [voter, v] of this.votes) {
        if (v.imposter && this.imposterIds.has(v.imposter)) add(voter, POINTS.goodVote);
        if (v.mrWhite && v.mrWhite === this.mrWhiteId) add(voter, POINTS.goodVote);
      }
      for (const id of this.speakingOrder) {
        const role = this._roleOf(id);
        if (winner === 'civils' && role === 'civil') add(id, POINTS.civilWin);
        if (winner === 'imposter' && role !== 'civil' && !this.eliminatedIds.has(id)) add(id, POINTS.imposterWin); // démasqué : il ne gagne rien, même si l'autre s'en sort
        if (winner === 'mr_white' && role === 'mr_white') add(id, POINTS.mrWhiteGuess);
      }
      for (const [id, n] of gained) this.scores.set(id, (this.scores.get(id) || 0) + n);
    }

    this.lastResult = {
      aborted,
      winner,
      reason,
      gameOver: true,
      themeId: this.pairThemeId,
      themeLabel: THEMES[this.pairThemeId]?.label || null,
      votesBy: Object.fromEntries(this.votes),
      points: Object.fromEntries(gained),
      // Tous les participants avec leur rôle (y compris ceux qui ont quitté)
      roles: this.speakingOrder.map(id => ({
        id,
        pseudo: this.snapshot.get(id)?.pseudo || '?',
        avatar: this.snapshot.get(id)?.avatar || null,
        role: this._roleOf(id),
        votesImposter: o?.tallyImp.get(id) || 0,
        votesMrWhite: o?.tallyMW.get(id) || 0,
        eliminated: this.eliminatedIds.has(id),
        left: !this._inRoom(id),
      })),
      eliminatedIds: eliminated,
      eliminatedAsImposter: o?.imp.id || null,
      eliminatedAsMrWhite: o?.mw.id || null,
      tiedImposter: !!o?.imp.tied,
      tiedMrWhite: !!o?.mw.tied,
      mrWhiteActive: this.mrWhiteActive,
      mrWhiteId: this.mrWhiteId,
      mrWhiteGuess: mrWhiteEliminated ? (this.mrWhiteGuess || '') : undefined,
      mrWhiteGuessCorrect: mrWhiteEliminated ? guessCorrect : undefined,
      imposterIds: [...this.imposterIds],
      imposterWord: this.imposterWord,
      civilWord: this.civilWord,
    };

    this.setPhase(PHASES.RESULTS);
  }

  /** Nouvelle partie directement depuis l'écran de résultats (nouveaux mots, nouveaux rôles). */
  _onNextMatch(playerId) {
    if (!this.room.canLead(playerId)) return this._error(playerId, 'NOT_HOST');
    if (this.phase !== PHASES.RESULTS) return this._error(playerId, 'BAD_PHASE');
    if (!this._startNewMatch()) {
      return this._error(playerId, 'NOT_ENOUGH_PLAYERS', `Il faut au moins ${ImposterGame.minPlayers} joueurs connectés.`);
    }
  }

  _onEndGame(playerId) {
    if (!this.room.canLead(playerId)) return this._error(playerId, 'NOT_HOST');
    this.cleanup();
    this.room.endGame({
      game: 'imposter',
      finalResult: this.lastResult,
      rounds: this.round,
    });
  }

  // ───────── States ─────────
  getPublicState() {
    const base = {
      phase: this.phase,
      round: this.round,
      eliminatedIds: [...this.eliminatedIds],
      speakingOrder: this.speakingOrder,
      speakingRound: this.speakingRound,
      descriptions: Object.fromEntries(this.descriptions),
      theme: this.options.showTheme && this.pairThemeId ? { id: this.pairThemeId, label: THEMES[this.pairThemeId]?.label } : null,
      scores: this._scoreboard(),
      options: {
        themes: this.options.themes,
        level: this.options.level,
        clueMode: this.options.clueMode,
        showTheme: this.options.showTheme,
        imposterCount: this.imposterCount,
        imposterKnows: this.options.imposterKnows,
        turnDurationSec: this.options.turnDurationSec,
        voteDurationSec: this.options.voteDurationSec,
        mrWhiteEnabled: this.mrWhiteActive,               // Mr White réellement en jeu
        mrWhiteRequested: this.options.mrWhiteEnabled,    // option cochée dans le lobby
      },
    };

    switch (this.phase) {
      case PHASES.REVEAL:
        return {
          ...base,
          revealEndsAt: this.revealEndsAt,
          readyIds: [...this.readyIds],
          dontKnowIds: [...this.dontKnowIds],
          dontKnowThreshold: this._dontKnowThreshold(),
        };

      case PHASES.DESCRIBE:
        return {
          ...base,
          currentSpeakerId: this.speakingOrder[this.currentSpeakerIdx] || null,
          turnEndsAt: this.turnEndsAt,
        };

      case PHASES.ROUND_END:
        return base;

      case PHASES.VOTE:
        return {
          ...base,
          votedIds: [...this.votes.keys()],
          voterIds: this._requiredVoterIds(),
          voteEndsAt: this.voteEndsAt,
        };

      case PHASES.MR_WHITE_GUESS:
        return { ...base, mrWhiteId: this.mrWhiteId, guessEndsAt: this.guessEndsAt };

      case PHASES.RESULTS:
        return { ...base, result: this.lastResult };

      default: return base;
    }
  }

  /**
   * État privé filtré.
   * - imposterKnows = true  -> on dit "tu es imposteur" et qui sont les autres imposteurs
   * - imposterKnows = false -> on dit juste le mot, sans révéler le rôle
   * - Mr White sait toujours qu'il est Mr White (il n'a pas de mot).
   */
  /** gmInfo : ce que voit le maître du jeu qui anime sans jouer. */
  getMasterState() {
    if (this.phase === PHASES.RESULTS || !this.civilWord) return {};
    const name = (id) => this.room.players.get(id)?.pseudo || '?';
    return { gmInfo: [
      { label: 'Mot des civils', text: this.civilWord },
      { label: 'Mot de l\'imposteur', text: this.imposterWord },
      { label: this.imposterIds.size > 1 ? 'Imposteurs' : 'Imposteur', text: [...this.imposterIds].map(name).join(', ') },
      ...(this.mrWhiteId ? [{ label: 'Mr White', text: name(this.mrWhiteId) }] : []),
    ] };
  }

  getPrivateStateFor(playerId) {
    // Spectateur : on lui dit qu'il observe, pas de mot, pas de role
    if (this.isSpectator(playerId)) {
      return { spectator: true };
    }

    const role = this._roleOf(playerId);
    const isMrWhite = role === 'mr_white';

    if ([PHASES.REVEAL, PHASES.DESCRIBE, PHASES.ROUND_END, PHASES.VOTE].includes(this.phase)) {
      const data = { word: this._wordOf(playerId) };
      if (isMrWhite || this.options.imposterKnows) {
        data.role = role;
        if (role === 'imposter' && this.imposterIds.size > 1) {
          data.fellowImposters = [...this.imposterIds].filter(id => id !== playerId);
        }
      } else {
        data.role = 'unknown';
      }
      if (this.phase === PHASES.VOTE) data.myVote = this.votes.get(playerId) || null;
      return data;
    }

    if (this.phase === PHASES.MR_WHITE_GUESS) {
      // Seul Mr White voit l'interface de devinette ; les autres voient un écran d'attente
      return { isMrWhite, role };
    }

    if (this.phase === PHASES.RESULTS) {
      return { role, wasImposter: role === 'imposter', wasMrWhite: isMrWhite };
    }
    return {};
  }

  /** Classement cumulé (joueurs encore là, ou qui ont marqué). */
  _scoreboard() {
    return [...this.scores.entries()]
      .filter(([id, pts]) => this._inRoom(id) || pts > 0)
      .map(([id, points]) => {
        const p = this.room.players.get(id) || this.snapshot.get(id) || {};
        return { id, pseudo: p.pseudo || '?', avatar: p.avatar || null, points, left: !this._inRoom(id) };
      })
      .sort((a, b) => b.points - a.points);
  }

  _error(playerId, code, message) {
    this.room.emitToPlayer(playerId, 'error', { code, message: message || code });
  }
}
