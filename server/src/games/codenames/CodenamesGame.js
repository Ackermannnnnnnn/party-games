import { BaseGame } from '../../core/BaseGame.js';
import { logger } from '../../utils/logger.js';
import { WORDS } from './words.js';
import { between, oneOf, yes } from '../kit/settings.js';

/**
 * Codenames : deux équipes (rouge et bleue). Dans chaque équipe, un maître-espion voit la
 * couleur secrète des 25 cartes et donne des indices d'UN mot + un nombre ; ses agents
 * touchent les cartes qu'ils pensent être les leurs.
 *
 *   - carte de son équipe : on peut continuer (jusqu'à nombre + 1 essais)
 *   - carte neutre ou adverse : fin du tour
 *   - l'assassin : l'équipe perd immédiatement
 * La première équipe qui découvre toutes ses cartes gagne.
 *
 * À deux ou trois (ou si l'hôte le choisit), tout le monde joue dans la même équipe contre le jeu :
 * à la fin de chaque tour, le jeu découvre une de ses cartes. Il faut finir avant lui.
 *
 * Phases : TEAMS (choix des équipes et des rôles) -> PLAYING -> GAME_OVER
 */
const PHASES = { TEAMS: 'TEAMS', PLAYING: 'PLAYING', GAME_OVER: 'GAME_OVER' };
const TEAMS = ['red', 'blue'];
const other = (team) => (team === 'red' ? 'blue' : 'red');
const TIMERS = [0, 45, 60, 90, 120, 180];
/** Cartes de l'équipe qui commence et de l'autre, selon la taille de la grille. */
const GRIDS = { 16: [6, 5], 20: [8, 7], 25: [9, 8], 30: [10, 9] };
const DEFAULTS = { mode: 'duel', turnSec: 0, grid: 25, assassins: 1, extra: 1, rotate: true };
const MAX_CLUE = 30;

/** Comparaison sans accents ni majuscules. */
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');

export class CodenamesGame extends BaseGame {
  static id = 'codenames';
  static label = 'Codenames';
  static minPlayers = 2;
  static maxPlayers = 14;
  static masterActions = ['joinTeam', 'startRound', 'newBoard', 'cancelClue', 'passTurn'];
  static teamsFor(o, { n = 0 } = {}) { return o?.mode === 'ensemble' || n < 4 ? null : { solo: false, min: 2, max: 2, minSize: 2 }; }
  static live = ['turnSec', 'extra', 'rotate'];

  static getOptionsManifest() {
    return {
      defaults: DEFAULTS,
      timers: TIMERS.map((s) => ({ id: s, label: s === 0 ? 'Sans limite' : `${s} secondes par étape` })),
    };
  }

  static sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw || {}) };
    return {
      mode: oneOf(o.mode, ['duel', 'ensemble'], DEFAULTS.mode),
      turnSec: oneOf(o.turnSec, TIMERS, DEFAULTS.turnSec),
      grid: oneOf(o.grid, Object.keys(GRIDS).map(Number), DEFAULTS.grid),
      assassins: between(o.assassins, 0, 3, DEFAULTS.assassins),
      extra: between(o.extra, 0, 2, DEFAULTS.extra),    // essais en plus du nombre annoncé
      rotate: yes(o.rotate, DEFAULTS.rotate),           // l'espion change à chaque nouvelle grille
      oral: o.oral === true,
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = CodenamesGame.sanitize(options);
    this.coop = false;          // tous dans la même équipe, contre le jeu
    this.spied = new Map();     // playerId -> nombre de fois maître-espion
    this.members = new Map();   // playerId -> { team: 'red'|'blue'|null, role: 'spy'|'agent' }
    this.round = 0;
    this.recentWords = [];
    this._resetBoard();
  }

  _resetBoard() {
    this.board = [];
    this.startingTeam = null;
    this.turn = null;           // { team, stage: 'CLUE'|'GUESS', clue, guessesLeft, endsAt }
    this.history = [];
    this.winner = null;
    this.reason = null;
    this.totals = null;
    this.late = null;           // le tour d'avant s'est arrêté au chrono : { team, stage }
    this.rival = null;          // seul contre le jeu : dernière carte que le jeu a découverte
  }

  // ───────── Helpers ─────────
  _member(id) { return this.members.get(id); }
  _present(id) { return !!this.room.players.get(id)?.connected; }
  _spyOf(team) {
    for (const [id, m] of this.members) if (m.team === team && m.role === 'spy' && this.room.players.has(id)) return id;
    return null;
  }
  _agentsOf(team) {
    return [...this.members].filter(([id, m]) => m.team === team && m.role === 'agent' && this.room.players.has(id)).map(([id]) => id);
  }
  _remaining(team) { return this.board.filter((c) => c.color === team && !c.revealed).length; }

  get teams() { return this.coop ? ['red'] : TEAMS; }

  /** À moins de quatre, on joue ensemble ; à quatre ou plus, c'est l'hôte qui choisit. */
  _syncMode() {
    const coop = this.options.mode === 'ensemble' || this.playerIds.length < 4;
    if (coop) for (const m of this.members.values()) if (m.team !== 'red') { m.team = 'red'; m.role = 'agent'; }
    if (coop && !this._spyOf('red') && this._agentsOf('red').length > 1) this.members.get(this.pickRandom(this._agentsOf('red'))).role = 'spy';
    if (!coop && this.coop) for (const m of this.members.values()) { m.team = null; m.role = 'agent'; }
    this.coop = coop;
  }

  /** Chaque équipe a un maître-espion et au moins un agent. */
  _teamsReady() {
    return this.teams.every((t) => this._spyOf(t) && this._agentsOf(t).length > 0);
  }

  _ensureMember(id) {
    if (!this.members.has(id) && this.room.players.has(id)) this.members.set(id, { team: this.coop ? 'red' : null, role: 'agent' });
  }

  // ───────── Lifecycle ─────────
  start() {
    this._toTeams();
    if (!this.lineup || this.coop) return;
    // équipes déjà composées : il ne reste qu'à choisir les maîtres-espions
    for (const [id, t] of this.lineup.of) if (this.room.players.has(id)) this.members.set(id, { team: TEAMS[t], role: 'agent' });
    for (const t of TEAMS) { const list = this._agentsOf(t).filter((id) => this._present(id)); if (list.length) this.members.get(this.pickRandom(list)).role = 'spy'; }
    this.room.emitGameState();
  }

  teamBoard() { return null; } // le plateau affiche déjà les équipes

  /** Le maître du jeu voit la grille secrète. */
  getMasterState() { return this.board.length ? { team: null, role: 'master', key: this.board.map((c) => c.color) } : {}; }

  _toTeams() {
    this.clearAllTimers();
    this._resetBoard();
    for (const id of this.playerIds) this._ensureMember(id);
    this._syncMode();
    this.setPhase(PHASES.TEAMS);
  }

  onPlayerJoinedMidGame(playerId) {
    this._ensureMember(playerId);   // il choisira son équipe (en partie : comme agent)
    if (this.phase === PHASES.TEAMS) this._syncMode();
    this.room.emitGameState();
  }

  /** Après un départ : un agent remplace le maître-espion, une équipe nombreuse prête quelqu'un. Faux si c'est impossible. */
  _repairTeams() {
    for (const t of this.teams) {
      const size = (x) => this._agentsOf(x).length + (this._spyOf(x) ? 1 : 0);
      if (!this.coop && size(t) < 2 && size(other(t)) >= 3) { const id = this._agentsOf(other(t)).at(-1); if (id) this.members.set(id, { team: t, role: 'agent' }); }
      if (!this._spyOf(t) && this._agentsOf(t).length >= 2) this.members.get(this._agentsOf(t)[0]).role = 'spy';
    }
    return this._teamsReady();
  }

  onPlayerLeft(playerId) {
    this.points?.delete(playerId);
    this.members.delete(playerId);
    if (this.phase === PHASES.PLAYING && !this._repairTeams()) {
      this.room.broadcast('room:notice', { code: 'TEAMS', message: this.playerIds.length < 4 ? 'Vous n\'êtes plus assez pour deux équipes : vous jouez maintenant ensemble, contre le jeu.' : 'Il manque du monde dans une équipe : refaites les équipes.' });
      return this._toTeams();
    }
    if (this.phase === PHASES.TEAMS) this._syncMode();
    if (this.phase === PHASES.PLAYING && this.turn) {
      const team = this.turn.team;
      const noAgentLeft = this.turn.stage === 'GUESS' && this._agentsOf(team).length === 0;
      if (noAgentLeft) this._endTurn();
    }
    this.room.emitGameState();
  }

  _newBoard() {
    this.clearAllTimers();
    this._resetBoard();
    this.round += 1;
    const pool = WORDS.filter((w) => !this.recentWords.includes(w));
    const size = this.options.grid;
    const [first, second] = GRIDS[size];
    const words = this.shuffle(pool.length >= size ? pool : WORDS).slice(0, size);
    this.recentWords = [...words, ...this.recentWords].slice(0, 150);
    this.startingTeam = this.coop || Math.random() < 0.5 ? 'red' : 'blue';
    this.totals = { [this.startingTeam]: first, [other(this.startingTeam)]: second };
    for (const t of this.teams) { const id = this._spyOf(t); this.spied.set(id, (this.spied.get(id) || 0) + 1); }
    const colors = this.shuffle([
      ...Array(first).fill(this.startingTeam),
      ...Array(second).fill(other(this.startingTeam)),
      ...Array(size - first - second - this.options.assassins).fill('neutral'),
      ...Array(this.options.assassins).fill('assassin'),
    ]);
    this.board = words.map((word, i) => ({ word, color: colors[i], revealed: false, revealedBy: null }));
    this._startTurn(this.startingTeam);
    logger.info({ room: this.room.code, round: this.round, starting: this.startingTeam }, 'Codenames: new board');
  }

  _armTimer() {
    this.clearAllTimers();
    this.turn.endsAt = null;
    if (!this.options.turnSec) return;
    // premier indice de chaque espion sur une grille neuve : il doit d'abord la lire, il a le double
    const first = this.turn.stage === 'CLUE' && !this.history.some((h) => h.team === this.turn.team);
    const ms = this.options.turnSec * (first ? 2 : 1) * 1000;
    this.turn.endsAt = Date.now() + ms;
    this.setTimer(ms, () => {
      if (this.phase !== PHASES.PLAYING) return;
      this.late = { team: this.turn.team, stage: this.turn.stage };
      this._endTurn(true);
    });
  }

  _startTurn(team) {
    this.points = new Map();
    this.turn = { team, stage: 'CLUE', clue: null, guessesLeft: 0, endsAt: null };
    this._armTimer();
    this.setPhase(PHASES.PLAYING);
  }

  _endTurn(late = false) {
    if (!late) this.late = null;
    if (!this.coop) return this._startTurn(other(this.turn.team));
    // contre le jeu : il découvre une de ses cartes, et c'est de nouveau à nous
    const left = this.board.filter((c) => c.color === 'blue' && !c.revealed);
    const card = this.pickRandom(left);
    if (card) { card.revealed = true; this.rival = card.word; }
    this.room.broadcast('game:event', { type: 'rival', payload: { word: card?.word } });
    if (left.length <= 1) return this._finish('blue', 'RIVAL');
    this._startTurn('red');
  }

  _finish(winner, reason) {
    this.clearAllTimers();
    this.winner = winner;
    this.reason = reason;
    if (this.turn) this.turn.endsAt = null;
    this.setPhase(PHASES.GAME_OVER);
  }

  // ───────── Actions ─────────
  handleAction(playerId, type, payload) {
    this._ensureMember(playerId); // (le maître du jeu qui anime n'est pas un membre)
    const isHost = this.room.canLead(playerId);
    switch (type) {
      case 'joinTeam':        return this._onJoinTeam(playerId, payload);
      case 'randomTeams':     return isHost ? this._onRandomTeams() : this._notHost(playerId);
      case 'startRound':      return isHost ? this._onStartRound(playerId) : this._notHost(playerId);
      case 'cancelClue':      return isHost ? this._onCancelClue() : this._notHost(playerId);
      case 'passTurn':        return isHost ? this.phase === PHASES.PLAYING && this._endTurn() : this._notHost(playerId);
      case 'giveClue':        return this._onGiveClue(playerId, payload);
      case 'reveal':          return this._onReveal(playerId, payload);
      case 'point':           return this._onPoint(playerId, payload);
      case 'endTurn':         return this._onEndTurnAction(playerId);
      case 'claimSpymaster':  return this._onClaimSpymaster(playerId);
      case 'newBoard':        return isHost ? this._onNewBoard(playerId) : this._notHost(playerId);
      case 'changeTeams':     return isHost ? this._onChangeTeams() : this._notHost(playerId);
      case 'endGame':
        if (!isHost) return this._notHost(playerId);
        this.cleanup();
        return this.room.endGame({ game: 'codenames', rounds: this.round });
      default:
        return this._error(playerId, 'UNKNOWN_ACTION', `Action inconnue: ${type}`);
    }
  }

  _onJoinTeam(playerId, payload) {
    // avant la partie, l'hôte peut aussi placer les autres et choisir les maîtres-espions
    const placing = this.phase === PHASES.TEAMS && payload?.id && payload.id !== playerId && this.room.canLead(playerId) && this.members.has(payload.id);
    if (placing) playerId = payload.id;
    const team = payload?.team;
    if (!this.teams.includes(team)) return this._error(playerId, 'BAD_TEAM');
    const me = this._member(playerId);
    if (!me) return undefined; // le maître du jeu ne se place pas lui-même
    if (this.phase === PHASES.TEAMS) {
      const role = payload?.role === 'spy' ? 'spy' : 'agent';
      const spy = this._spyOf(team);
      if (role === 'spy' && spy && spy !== playerId && (this.coop || placing)) this._member(spy).role = 'agent'; // une seule équipe : on échange les rôles
      else if (role === 'spy' && spy && spy !== playerId) {
        return this._error(playerId, 'SPY_TAKEN', 'Cette équipe a déjà un maître-espion.');
      }
      me.team = team;
      me.role = role;
    } else {
      // En cours de partie : on peut rejoindre une équipe comme agent seulement
      if (me.team) return this._error(playerId, 'ALREADY_IN_TEAM', 'Tu es déjà dans une équipe.');
      me.team = team;
      me.role = 'agent';
    }
    this.room.emitGameState();
  }

  _onRandomTeams() {
    if (this.phase !== PHASES.TEAMS) return;
    const ids = this.shuffle(this.playerIds.filter((id) => this._present(id)));
    ids.forEach((id, i) => {
      this._ensureMember(id);
      const m = this._member(id);
      m.team = this.teams[i % this.teams.length];
      m.role = i < this.teams.length ? 'spy' : 'agent';
    });
    this.room.emitGameState();
  }

  _onStartRound(playerId) {
    if (this.phase !== PHASES.TEAMS) return;
    if (!this._teamsReady()) {
      return this._error(playerId, 'TEAMS_NOT_READY', 'Chaque équipe a besoin d\'un maître-espion et d\'au moins un agent.');
    }
    this._newBoard();
  }

  _onGiveClue(playerId, payload) {
    if (this.phase !== PHASES.PLAYING || this.turn.stage !== 'CLUE') return;
    if (this._spyOf(this.turn.team) !== playerId) return this._error(playerId, 'NOT_SPY', "Ce n'est pas à toi de donner l'indice.");
    // Mode Réunis : l'indice est dit à voix haute ; l'écrire en plus est facultatif (il s'affiche pour tous)
    const word = String(payload?.word ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_CLUE);
    if (!word && this.options.oral) return this._clue(playerId, null, payload?.count);
    if (!word) return this._error(playerId, 'EMPTY_CLUE', 'Donne un mot.');
    if (/\s/.test(word)) return this._error(playerId, 'ONE_WORD', "L'indice doit être un seul mot.");
    const n = norm(word);
    const clash = this.board.find((c) => !c.revealed && (norm(c.word) === n || (n.length >= 3 && norm(c.word).includes(n)) || (norm(c.word).length >= 3 && n.includes(norm(c.word)))));
    if (clash) return this._error(playerId, 'BOARD_WORD', `Interdit : l'indice ressemble à une carte (« ${clash.word} »).`);
    this._clue(playerId, word, payload?.count);
  }

  /** Le maître du jeu refuse un indice interdit : l'espion en donne un autre, tant qu'aucune carte n'est retournée. */
  _onCancelClue() {
    if (this.phase !== PHASES.PLAYING || this.turn.stage !== 'GUESS' || this.history.at(-1)?.guesses.length) return;
    this.history.pop();
    this.points = new Map();
    this.turn = { ...this.turn, stage: 'CLUE', clue: null, guessesLeft: 0 };
    this._armTimer();
    this.room.emitGameState();
  }

  _clue(playerId, word, raw) {
    this.late = null;
    const unlimited = raw === 'inf' || raw === -1;
    const count = unlimited ? -1 : Math.max(0, Math.min(9, parseInt(raw, 10) || 0));
    this.turn.clue = { word, count };
    this.turn.stage = 'GUESS';
    // nombre annoncé + essais en plus ; 0 ou ∞ : sans limite (jusqu'à une erreur)
    this.turn.guessesLeft = count > 0 ? count + this.options.extra : null;
    this.history.push({ team: this.turn.team, spyId: playerId, word, count, guesses: [] });
    this._armTimer();
    this.room.emitGameState();
  }

  _onReveal(playerId, payload) {
    if (this.phase !== PHASES.PLAYING || this.turn.stage !== 'GUESS') return;
    const me = this._member(playerId);
    if (!me || me.team !== this.turn.team || me.role !== 'agent') {
      return this._error(playerId, 'NOT_YOUR_TURN', "Ce n'est pas à toi de jouer.");
    }
    const index = parseInt(payload?.index, 10);
    const card = this.board[index];
    if (!card || card.revealed) return;

    card.revealed = true;
    card.revealedBy = playerId;
    const p = this.room.players.get(playerId);
    card.by = { pseudo: p?.pseudo || '?', avatar: p?.avatar };
    for (const [id, i] of this.points) if (i === index) this.points.delete(id);
    const team = this.turn.team;
    this.history[this.history.length - 1]?.guesses.push({ word: card.word, color: card.color, by: playerId, pseudo: card.by.pseudo });

    if (card.color === 'assassin') return this._finish(other(team), 'ASSASSIN');
    if (this._remaining('red') === 0) return this._finish('red', 'ALL_FOUND');
    if (this._remaining('blue') === 0) return this._finish('blue', 'ALL_FOUND');

    if (card.color !== team) return this._endTurn();
    if (this.turn.guessesLeft !== null) {
      this.turn.guessesLeft -= 1;
      if (this.turn.guessesLeft <= 0) return this._endTurn();
    }
    this.room.emitGameState();
  }

  /** Un agent montre à son équipe la carte qu'il envisage (index, ou null pour retirer). */
  _onPoint(playerId, payload) {
    if (this.phase !== PHASES.PLAYING || this.turn.stage !== 'GUESS') return;
    const me = this._member(playerId);
    if (!me || me.team !== this.turn.team || me.role !== 'agent') return;
    const index = payload?.index === null ? null : parseInt(payload?.index, 10);
    if (index === null || !this.board[index] || this.board[index].revealed) this.points.delete(playerId);
    else this.points.set(playerId, index);
    this.room.emitGameState();
  }

  _onEndTurnAction(playerId) {
    if (this.phase !== PHASES.PLAYING || this.turn.stage !== 'GUESS') return;
    const me = this._member(playerId);
    if (!me || me.team !== this.turn.team || me.role !== 'agent') return this._error(playerId, 'NOT_YOUR_TURN');
    this._endTurn();
  }

  /** Le maître-espion est parti : un coéquipier prend sa place. */
  _onClaimSpymaster(playerId) {
    const me = this._member(playerId);
    if (!me?.team) return this._error(playerId, 'NO_TEAM', "Rejoins d'abord une équipe.");
    if (this._spyOf(me.team)) return this._error(playerId, 'SPY_TAKEN', 'Ton équipe a déjà un maître-espion.');
    me.role = 'spy';
    this.room.emitGameState();
  }

  _onNewBoard() {
    if (this.phase === PHASES.TEAMS) return;
    if (!this._teamsReady() || (this.coop && this.options.mode !== 'ensemble' && this.playerIds.length >= 4)) return this._toTeams();
    if (this.options.rotate) this._rotateSpies();
    this._newBoard();
  }

  /** Nouvelle grille : dans chaque équipe, l'espion devient celui qui l'a le moins été. */
  _rotateSpies() {
    for (const t of this.teams) {
      const spy = this._spyOf(t);
      const next = this._agentsOf(t).filter((id) => this._present(id)).sort((a, b) => (this.spied.get(a) || 0) - (this.spied.get(b) || 0))[0];
      if (!next || (this.spied.get(next) || 0) >= (this.spied.get(spy) || 0)) continue;
      if (spy) this._member(spy).role = 'agent';
      this._member(next).role = 'spy';
    }
  }

  _onChangeTeams() { this._toTeams(); }

  // ───────── States ─────────
  getPublicState() {
    const players = this.playerIds.map((id) => {
      const p = this.room.players.get(id);
      const m = this._member(id) || { team: null, role: 'agent' };
      return { id, pseudo: p.pseudo, avatar: p.avatar, connected: p.connected, team: m.team, role: m.role };
    });
    const over = this.phase === PHASES.GAME_OVER;
    return {
      phase: this.phase,
      round: this.round,
      options: this.options,
      players,
      spies: { red: this._spyOf('red'), blue: this._spyOf('blue') },
      teamsReady: this._teamsReady(),
      startingTeam: this.startingTeam,
      // Couleur visible seulement une fois la carte retournée (ou en fin de partie)
      board: this.board.map((c) => ({
        word: c.word,
        revealed: c.revealed,
        revealedBy: c.revealedBy,
        by: c.by || null,
        color: c.revealed || over ? c.color : null,
      })),
      remaining: this.board.length ? { red: this._remaining('red'), blue: this._remaining('blue') } : null,
      totals: this.board.length ? this.totals : null,
      coop: this.coop, rival: this.rival,
      turn: this.turn, late: this.late,
      points: this.phase === PHASES.PLAYING && this.points ? [...this.points].map(([id, index]) => ({ id, index })) : [],
      history: this.history,
      winner: this.winner,
      reason: this.reason,
    };
  }

  getPrivateStateFor(playerId) {
    const m = this._member(playerId);
    const data = { team: m?.team || null, role: m?.role || 'agent' };
    // Le maître-espion voit la grille secrète
    if (m?.role === 'spy' && m.team && this.board.length && this._spyOf(m.team) === playerId) {
      data.key = this.board.map((c) => c.color);
    }
    return data;
  }

  _notHost(playerId) { return this._error(playerId, 'NOT_HOST', "Seul le maître du jeu peut faire ça."); }
  _error(playerId, code, message) {
    this.room.emitToPlayer(playerId, 'error', { code, message: message || code });
  }
}
