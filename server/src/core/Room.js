import { logger } from '../utils/logger.js';
import { Party } from './Party.js';
import { Player } from './Player.js';
import { TV_ID, togetherOptions } from './together.js';
import { awardMatch } from '../profiles/profiles.js';
import { choicesFor, deal, planFor, ruleFor, sizesNow, sizesOf, smallest } from './teams.js';

export const MAX_PLAYERS = 20;
export const MAX_CHAT_HISTORY = 50;
export const MAX_GUESTS = 10;

/** Actions qui font avancer la partie : réunis, deux personnes appuient souvent en même temps. */
const LEAD_ACTIONS = new Set(['next', 'nextRound', 'nextMatch', 'nextSpeakingRound', 'startVote', 'forceScoring', 'skip', 'skipSpeaker', 'stop', 'begin', 'startRound', 'finish', 'restart', 'newBoard', 'albumNext', 'spoke']);
/** Ce que peut faire le maître du jeu quand il regarde sans jouer. */
const MASTER_ACTIONS = new Set([...LEAD_ACTIONS, 'restart', 'endGame', 'resetScores', 'shuffle', 'changeTeams', 'randomTeams', 'albumGoto', 'skipRound', 'sync', 'fix', 'forceNext', 'edit']);
const LEAD_GAP_MS = 900;   // quelqu'un d'autre vient de faire avancer la partie
const PHASE_GAP_MS = 350;  // l'écran n'a pas encore changé sur ce téléphone
const LEFT_TOGETHER_MS = 45 * 60_000; // réunis : un téléphone en veille n'est pas un départ

/** Ce qu'un jeu voit de la room : seulement ceux qui jouent. Tout le reste passe à la vraie room. */
function tableOf(room) {
  return new Proxy(room, {
    get(target, key) { if (key === 'players') return target.active(); const v = target[key]; return typeof v === 'function' ? v.bind(target) : v; },
    set(target, key, v) { target[key] = v; return true; },
  });
}

export class Room {
  /**
   * @param {string} code
   * @param {import('socket.io').Server} io
   */
  constructor(code, io) {
    this.code = code;
    this.io = io;
    this.players = new Map();   // playerId -> Player
    this.hostId = null;
    this.gameId = null;         // ex: 'imposter' (jeu en cours)
    this.gameInstance = null;   // instance courante
    this.selectedGameId = 'imposter'; // jeu pré-sélectionné dans le lobby
    // Options de jeu synchronisées entre l'hôte et tous les joueurs (par jeu)
    this.gameOptions = {}; // { [gameId]: options }
    this.chat = [];             // historique limité
    this.createdAt = Date.now();
    // Joueurs expulsés par l'hôte : pseudo (minuscules) ou id -> fin de l'interdiction (timestamp)
    this.kicked = new Map();
    this.emptySince = null;
    // Anti-répétition : IDs des questions vues lors des 5 dernières parties Quiz
    // Format: [[ids partie 1], [ids partie 2], ...] (max 5 entrées, plus récente en tête)
    this.recentQuizQuestionIds = [];
    this.party = null;          // mode soirée (voir Party.js)
    this.together = false;      // tout le monde est dans la même pièce (voir together.js)
    this.guests = new Map();    // joueurs sans téléphone (id -> Player), hors partie
    this.watchers = new Set();  // joueurs qui regardent sans jouer (ids)
    this.masterSees = true;     // le maître du jeu qui regarde voit les réponses et les rôles
    this.teams = new Map();     // dernière composition des équipes (id → n° d'équipe)
    this.teamPlans = {};        // nombre d'équipes choisi, par jeu (0 : chacun pour soi)
    this.briefing = null;       // préparation avant la partie : { GameClass, options, ready }
    this.screens = new Set();   // sockets des écrans (télé, PC) qui affichent la partie
  }

  setTogether(on) { this.together = !!on; this.emitRoomState(); }

  /** Qui peut faire avancer la partie : l'hôte, ou n'importe quel joueur quand tout le monde est dans la pièce.
   *  Un maître du jeu qui anime sans jouer est là pour ça : lui seul passe, relance ou arrête (tant qu'il est connecté). */
  canLead(playerId) { return playerId === this.hostId || (this.together && this.players.has(playerId) && !this.masterHere); }

  get masterHere() { return this.watchers.has(this.hostId) && this.players.get(this.hostId)?.connected !== false; }

  /** Temps pendant lequel on garde la place d'un joueur déconnecté. */
  graceMs(normal) { return this.together ? Math.max(normal, LEFT_TOGETHER_MS) : normal; }

  /** Réglages changés pendant la partie : gardés aussi pour la suivante. */
  tune(options) {
    const changed = this.gameInstance.tune(options);
    if (!Object.keys(changed).length) return changed;
    this.gameOptions[this.gameId] = { ...this.gameOptions[this.gameId], ...changed };
    this.emitRoomState();
    return changed;
  }

  // ───────── Qui joue, qui regarde ─────────
  /** Ceux qui jouent (id → Player). */
  active() { return this.watchers.size ? new Map([...this.players].filter(([id]) => !this.watchers.has(id))) : this.players; }

  /** Ceux qui seront à la table pour ce jeu. */
  seated(GameClass) {
    const ids = [...this.active().values()].filter((p) => !p.guest && p.connected).map((p) => p.id);
    return GameClass?.guests ? [...ids, ...this.guests.keys()] : ids;
  }

  /** Un joueur passe spectateur, ou se remet à jouer ; possible aussi pendant une partie. */
  setWatching(id, on) {
    const p = this.players.get(id);
    if (!p || p.guest || this.watchers.has(id) === on) return;
    if (on) this.watchers.add(id); else this.watchers.delete(id);
    if (this._autoWatch === id) this._autoWatch = null; // il a choisi lui-même
    this.emitRoomState();
    if (!this.gameInstance) return;
    try {
      if (on) this.gameInstance.onPlayerLeft?.(id);
      else { this.gameInstance.enroll(id); this.gameInstance.onPlayerJoinedMidGame?.(id); }
    } catch (e) { logger.error({ room: this.code, err: e?.stack || String(e) }, 'setWatching failed'); }
    this.emitGameState();
  }

  giveHost(id) {
    const p = this.players.get(id);
    if (!p || p.guest || id === this.hostId) return;
    this.hostId = id;
    this.broadcast('room:notice', { code: 'HOST_CHANGED', message: `👑 ${p.pseudo} est maintenant maître du jeu.` });
    this.gameInstance?.onHostChanged?.();
    this.emitRoomState();
    this.emitGameState();
  }

  // ───────── Préparation : règles, qui joue, équipes ─────────
  openBriefing(Base, options = {}) {
    const GameClass = Base.variant?.(options) || Base;
    // un jeu mené par un maître du jeu : l'hôte y est mis d'office (il peut repasser joueur), et rejoue au jeu suivant
    const wants = typeof GameClass.wantsMaster === 'function' ? GameClass.wantsMaster(options) : GameClass.wantsMaster;
    if (wants && this.humans().filter((p) => p.id === this.hostId || !this.watchers.has(p.id)).length > GameClass.minPlayers) { if (!this.watchers.has(this.hostId)) { this.watchers.add(this.hostId); this._autoWatch = this.hostId; } }
    else if (this._autoWatch) { this.watchers.delete(this._autoWatch); this._autoWatch = null; }
    this.briefing = { GameClass, options, ready: new Set() };
    this._arrange();
    this.emitRoomState();
  }

  closeBriefing() { if (!this.briefing) return; this.briefing = null; this.emitRoomState(); }

  _rule(GameClass, options) { return ruleFor(GameClass, options, { together: this.together, n: this.seated(GameClass).length }); }

  /** Équipes de ce jeu avec les joueurs présents. On garde la composition précédente si elle tient encore. */
  _arrange({ fresh = false } = {}) {
    const { GameClass, options } = this.briefing;
    const rule = this._rule(GameClass, options); const ids = this.seated(GameClass);
    const n = rule ? planFor(rule, ids.length, this.teamPlans[GameClass.id] ?? (rule.prefer ?? (rule.solo ? 0 : 2))) : null;
    if (!n) return;
    const now = new Map(ids.filter((id) => this.teams.get(id) < n).map((id) => [id, this.teams.get(id)]));
    if (fresh || sizesNow(now, n).some((s) => s < rule.minSize)) { for (const [id, t] of deal(ids, n)) this.teams.set(id, t); return; }
    for (const id of ids) if (!now.has(id)) { const t = smallest(now, n); now.set(id, t); this.teams.set(id, t); }
  }

  /** Les équipes telles qu'elles seront au lancement, et ce qui manque pour pouvoir jouer. */
  _lineup(GameClass, options) {
    const rule = this._rule(GameClass, options); const ids = this.seated(GameClass);
    if (!rule) return null;
    const n = planFor(rule, ids.length, this.teamPlans[GameClass.id] ?? (rule.prefer ?? (rule.solo ? 0 : 2)));
    if (n === null) return null;
    const of = new Map();
    if (n) for (const id of ids) of.set(id, this.teams.get(id) < n ? this.teams.get(id) : smallest(of, n));
    return { n, of, rule, ok: !n || sizesNow(of, n).every((s) => s >= rule.minSize) };
  }

  /** L'hôte (ou un joueur, pour lui-même) compose la partie. */
  brief(pid, type, payload = {}) {
    const b = this.briefing;
    if (!b || this.gameInstance) return;
    const lead = this.canLead(pid) && (pid === this.hostId || !this.watchers.has(pid));
    switch (type) {
      case 'ready': if (b.ready.has(pid)) b.ready.delete(pid); else b.ready.add(pid); break;
      case 'plan': if (!lead) return; this.teamPlans[b.GameClass.id] = Math.max(0, Math.min(5, parseInt(payload.n, 10) || 0)); this._arrange(); break;
      case 'shuffle': if (!lead) return; this._arrange({ fresh: true }); break;
      case 'move': {
        const id = payload.id || pid; const t = parseInt(payload.t, 10); const l = this._lineup(b.GameClass, b.options);
        if (!l?.n || !l.of.has(id) || !(t >= 0 && t < l.n) || (id !== pid && !lead)) return;
        this.teams.set(id, t);
        break;
      }
      default: return;
    }
    this.emitRoomState();
  }

  _briefingState() {
    const b = this.briefing;
    if (!b) return null;
    const ids = this.seated(b.GameClass); const l = this._lineup(b.GameClass, b.options);
    return {
      gameId: b.GameClass.id, seated: ids, minPlayers: b.GameClass.minPlayers, maxPlayers: b.GameClass.maxPlayers,
      ready: [...b.ready].filter((id) => ids.includes(id)),
      teams: l ? { n: l.n, of: Object.fromEntries(l.of), ok: l.ok, minSize: l.rule.minSize, choices: choicesFor(l.rule, ids.length).map((n) => ({ n, sizes: n ? sizesOf(ids.length, n) : [] })) } : null,
    };
  }

  /** Action d'un joueur dans la partie en cours. */
  act(playerId, type, payload) {
    if (this.watchers.has(playerId) && !(this.canLead(playerId) && (MASTER_ACTIONS.has(type) || (playerId === this.hostId && this.gameInstance.constructor.masterActions.includes(type))))) return undefined;
    if (this.together && LEAD_ACTIONS.has(type)) {
      const now = Date.now();
      const other = this._led && this._led.by !== playerId && now - this._led.at < LEAD_GAP_MS;
      if (other || now - (this.gameInstance._phaseAt || 0) < PHASE_GAP_MS) return undefined;
      this._led = { by: playerId, at: now };
    }
    return this.gameInstance.handleAction(playerId, type, payload);
  }

  // ───────── Joueurs sans téléphone ─────────
  /** Ils ne jouent qu'aux jeux où l'on peut se prêter un téléphone (GameClass.guests). */
  addGuest(pseudo, avatar = null) {
    if (this.guests.size >= MAX_GUESTS) return null;
    const p = new Player({ pseudo, avatar, socketId: null });
    p.guest = true;
    this.guests.set(p.id, p);
    if (this.gameInstance?.constructor.guests) this.addPlayer(p);
    this.emitRoomState();
    return p;
  }

  removeGuest(id) {
    if (!this.guests.delete(id)) return;
    if (this.players.delete(id)) this.gameInstance?.onPlayerLeft?.(id);
    this.emitRoomState();
  }

  /** Un joueur ajouté sans téléphone arrive finalement avec le sien : il reprend sa place. */
  claimGuest(pseudo, socketId) {
    const norm = pseudo.trim().toLowerCase();
    const p = [...this.guests.values()].find((x) => x.pseudo.trim().toLowerCase() === norm);
    if (!p) return null;
    this.guests.delete(p.id);
    p.guest = false; p.socketId = socketId; p.connected = true;
    if (!this.players.has(p.id)) this.addPlayer(p);
    return p;
  }

  humans() { return [...this.players.values()].filter((p) => !p.guest); }

  /** Un écran affiche la room : ce n'est pas un joueur, il ne reçoit aucun secret. */
  addScreen(socketId) {
    this.screens.add(socketId);
    this.together = true;
    this.emitRoomState();
    this.emitGameState();
  }

  removeScreen(socketId) {
    if (!this.screens.delete(socketId)) return;
    this.emitRoomState();
    this.emitGameState();
  }

  /** Enregistre les IDs des questions utilisées pour la dernière partie de quiz. */
  recordQuizGame(questionIds) {
    if (!Array.isArray(questionIds) || questionIds.length === 0) return;
    this.recentQuizQuestionIds.unshift([...questionIds]);
    if (this.recentQuizQuestionIds.length > 5) this.recentQuizQuestionIds.pop();
  }

  /** Renvoie l'ensemble des IDs à exclure (5 dernières parties). */
  getExcludedQuizQuestionIds() {
    return new Set(this.recentQuizQuestionIds.flat());
  }

  // ───────── Players ─────────
  addPlayer(player) {
    if (this.players.size >= MAX_PLAYERS) {
      throw new Error('ROOM_FULL');
    }
    // Note: on autorise le join meme si une partie est en cours.
    // Le jeu lui-meme decide si le joueur est spectateur ou actif.
    this.players.set(player.id, player);
    if (!this.hostId) this.hostId = player.id;
    this.emptySince = null;
    if (this.briefing) this._arrange();
    // Si une partie est en cours, on notifie le jeu (option pour init scoring etc.)
    this.gameInstance?.enroll?.(player.id);
    if (this.gameInstance && typeof this.gameInstance.onPlayerJoinedMidGame === 'function') {
      try {
        this.gameInstance.onPlayerJoinedMidGame(player.id);
      } catch (e) {
        logger.error({ room: this.code, err: e?.stack || String(e) }, 'onPlayerJoinedMidGame failed');
      }
    }
  }

  /** Cherche un joueur deconnecte avec ce pseudo (case-insensitive). */
  findDisconnectedByPseudo(pseudo) {
    const norm = pseudo.trim().toLowerCase();
    for (const p of this.players.values()) {
      if (!p.connected && p.pseudo.trim().toLowerCase() === norm) return p;
    }
    return null;
  }

  /** Vrai si un joueur connecte porte deja ce pseudo. */
  isPseudoTaken(pseudo) {
    const norm = pseudo.trim().toLowerCase();
    for (const p of this.players.values()) {
      if (p.connected && p.pseudo.trim().toLowerCase() === norm) return true;
    }
    return false;
  }

  /**
   * Retire un joueur. Renvoie `true` si le joueur retiré était l'hôte.
   * Le caller (socket handler) doit décider quoi faire (fermer la room).
   */
  removePlayer(playerId) {
    const wasHost = this.hostId === playerId;
    this.players.delete(playerId);
    this.watchers.delete(playerId); this.teams.delete(playerId);
    if (this.humans().length === 0) {
      this.players.clear();
      this.hostId = null;
      this.emptySince = Date.now();
    }
    return wasHost;
  }

  /**
   * Ferme la room : notifie tous les sockets et purge l'état.
   * Le caller doit ensuite appeler roomManager.delete(this.code).
   */
  /**
   * Donne le rôle d'hôte à un autre joueur (de préférence connecté).
   * Renvoie le nouvel hôte, ou null s'il n'y a personne.
   */
  transferHost(exceptId = null) {
    const candidates = this.humans().filter((p) => p.id !== exceptId);
    const next = candidates.find((p) => p.connected) || candidates[0] || null;
    this.hostId = next ? next.id : null;
    if (next) {
      logger.info({ room: this.code, host: next.pseudo }, 'Host transferred');
      this.broadcast('room:notice', { code: 'HOST_CHANGED', message: `👑 ${next.pseudo} est maintenant maître du jeu.` });
      this.gameInstance?.onHostChanged?.();
      this.emitRoomState();
      // Le jeu en cours renvoie son état (boutons d'hôte, etc.)
      this.emitGameState();
    }
    return next;
  }

  close(reason = 'HOST_LEFT') {
    this.broadcast('room:closed', { reason });
    if (this.gameInstance?.cleanup) this.gameInstance.cleanup();
    // Force chaque socket de la room à la quitter
    const socketsInRoom = this.io.sockets.adapter.rooms.get(this.code);
    if (socketsInRoom) {
      for (const sid of socketsInRoom) {
        const s = this.io.sockets.sockets.get(sid);
        if (s) {
          s.leave(this.code);
          s.data.roomCode = null;
          s.data.playerId = null;
          s.data.screenOf = null;
        }
      }
    }
    this.screens.clear();
    this.players.clear();
    this.gameInstance = null;
    this.gameId = null;
    logger.info({ code: this.code, reason }, 'Room closed');
  }

  /** Expulsé récemment (même pseudo ou même session) ? */
  isKicked({ pseudo, playerId } = {}) {
    const now = Date.now();
    for (const [k, until] of this.kicked) if (until < now) this.kicked.delete(k);
    return (!!pseudo && this.kicked.has(`p:${pseudo.trim().toLowerCase()}`)) || (!!playerId && this.kicked.has(`id:${playerId}`));
  }

  getPlayerBySocket(socketId) {
    for (const p of this.players.values()) {
      if (p.socketId === socketId) return p;
    }
    return null;
  }

  // ───────── Chat ─────────
  addChat(message) {
    this.chat.push(message);
    if (this.chat.length > MAX_CHAT_HISTORY) this.chat.shift();
  }

  // ───────── Broadcast helpers ─────────
  broadcast(event, data) {
    this.io.to(this.code).emit(event, data);
  }

  emitToPlayer(playerId, event, data) {
    const p = this.players.get(playerId);
    if (p && p.connected && p.socketId) this.io.to(p.socketId).emit(event, data);
  }

  // ───────── State publics ─────────
  toPublicState() {
    return {
      code: this.code,
      hostId: this.hostId,
      gameId: this.gameId,
      selectedGameId: this.selectedGameId,
      gameOptions: this.gameOptions, // synchronisé entre tous les joueurs
      players: this.humans().map(p => p.toPublic()),
      guests: [...this.guests.values()].map(p => p.toPublic()),
      party: this.party ? this.party.toPublic() : null,
      together: this.together,
      screens: this.screens.size,
      watchers: [...this.watchers], masterSees: this.masterSees, teamPlans: this.teamPlans,
      briefing: this._briefingState(),
    };
  }

  emitRoomState() {
    this.broadcast('room:state', this.toPublicState());
  }

  /** Diffuse l'état de jeu, filtré par joueur. */
  emitGameState() {
    if (!this.gameInstance) return;
    let publicState;
    try {
      publicState = this._public();
    } catch (e) {
      logger.error({ room: this.code, game: this.gameId, err: e?.stack || String(e) }, 'getPublicState failed');
      return;
    }
    for (const player of this.players.values()) {
      if (!player.connected || player.guest) continue;
      try {
        const privateState = this._private(player.id);
        this.emitToPlayer(player.id, 'game:state', { public: publicState, private: privateState });
      } catch (e) {
        logger.error({ room: this.code, game: this.gameId, err: e?.stack || String(e) }, 'getPrivateStateFor failed');
      }
    }
    for (const sid of this.screens) this._emitToScreen(sid, publicState);
  }

  /** État du jeu vu par tous, avec les équipes quand il y en a. */
  _public() {
    const g = this.gameInstance; const pub = g.getPublicState();
    if (!g.lineup) return pub;
    const board = g.teamBoard();
    return { ...pub, lineup: { n: g.lineup.n, of: Object.fromEntries(g.lineup.of), board, unit: g.constructor.teamUnit || 'pts' } };
  }

  /** Ce qu'un seul joueur reçoit. Un spectateur ne voit aucun secret, sauf le maître du jeu s'il le veut. */
  _private(id) {
    const g = this.gameInstance;
    if (!this.watchers.has(id)) return g.getPrivateStateFor(id);
    const seer = id === this.hostId && this.masterSees;
    return { ...(g.getScreenState?.() || {}), ...(seer ? { ...g.getMasterState?.(), gm: true } : {}), spectator: true, screen: true, watching: true };
  }

  /** Un écran voit ce que voit un spectateur, sans jamais rien de secret. */
  _emitToScreen(socketId, publicState) {
    try {
      const priv = this.gameInstance.getScreenState?.() || {};
      this.io.to(socketId).emit('game:state', { public: publicState, private: { ...priv, spectator: true, screen: true } });
    } catch (e) {
      logger.error({ room: this.code, game: this.gameId, err: e?.stack || String(e) }, 'screen state failed');
    }
  }

  emitScreenSync(socketId) {
    this.io.to(socketId).emit('room:state', this.toPublicState());
    if (this.gameInstance) this._emitToScreen(socketId, this._public());
    else this.io.to(socketId).emit('game:end', { sync: true });
  }

  /** Qui diffuse le son en mode Réunis : l'écran s'il y en a un, sinon l'hôte. */
  get speakerId() { return this.screens.size ? TV_ID : this.hostId; }

  /** Renvoie l'état de jeu à un seul joueur (reconnexion). */
  emitGameStateTo(playerId) {
    if (!this.gameInstance) return;
    try {
      this.emitToPlayer(playerId, 'game:state', {
        public: this._public(),
        private: this._private(playerId),
      });
    } catch (e) {
      logger.error({ room: this.code, err: e?.stack || String(e) }, 'emitGameStateTo failed');
    }
  }

  // ───────── Game lifecycle ─────────
  startGame(Base, options) {
    const GameClass = Base.variant?.(options) || Base;
    const lineup = this._lineup(GameClass, options);
    this.briefing = null;
    for (const g of this.guests.values()) { if (GameClass.guests) this.players.set(g.id, g); else this.players.delete(g.id); }
    try {
      this.gameInstance = new GameClass(tableOf(this), togetherOptions(GameClass.id, options, this.together));
      this.gameInstance.teamless = lineup?.n === 0; // « chacun pour soi » a été choisi
      if (lineup?.n && lineup.ok) this.gameInstance.lineup = { n: lineup.n, of: new Map(lineup.of) };
      this.gameId = this.gameInstance.id;
      this.gameInstance.start();
    } catch (e) {
      logger.error({ room: this.code, err: e?.stack || String(e) }, 'Game failed to start');
      try { this.gameInstance?.cleanup?.(); } catch {}
      for (const id of this.guests.keys()) this.players.delete(id);
      this.gameInstance = null;
      this.gameId = null;
      this.broadcast('error', { code: 'START_FAILED', message: "Le jeu n'a pas pu démarrer. Réessaie !" });
      this.emitRoomState();
      return;
    }
    if (!this.gameInstance) return; // le jeu a pu s'arrêter tout seul (composition invalide…)
    this.emitRoomState();
    this.emitGameState();
    logger.info({ room: this.code, game: this.gameId }, 'Game started');
  }

  /** Une partie vient de se terminer (appelé par l'historique) : points de la soirée, XP des profils. */
  onMatchEnd(game, record) {
    const { kind, list, person } = record.standings;
    if (this.party?.record(game.id, kind, list, person)) this.emitRoomState();
    if (game.id === 'prophunt') return; // Prop Hunt compte ses propres statistiques (tirs, survies…)
    const entries = [];
    for (const s of list) {
      const p = this.players.get(s.id);
      if (p?.profileKey) entries.push({ ...s, key: p.profileKey, name: p.pseudo });
    }
    if (!entries.length) return;
    awardMatch({ gameId: game.id, kind, players: list.length, durationSec: record.durationSec, entries, partyWin: false }).then((res) => {
      for (const e of entries) {
        const r = res[e.key]; const p = this.players.get(e.id);
        if (!r || !p) continue;
        p.level = r.level;
        this.emitToPlayer(e.id, 'match:progress', { ...r, gameId: game.id });
      }
      this.emitRoomState();
    }).catch((e) => logger.error({ err: e?.message }, 'award failed'));
  }

  // ───────── Mode soirée ─────────
  startParty(gameIds) {
    this.party = new Party(gameIds);
    this.selectedGameId = this.party.current.gameId;
    this.emitRoomState();
  }

  /** Jeu suivant (ou podium final). Si une partie est encore affichée, on la quitte. */
  nextPartyStep() {
    if (!this.party) return;
    this.party.next();
    if (this.party.current) this.selectedGameId = this.party.current.gameId;
    if (this.gameInstance) {
      try { this.gameInstance.cleanup?.(); } catch { /* le jeu s'arrête quand même */ }
      this.endGame({ party: true });
    } else this.emitRoomState();
    if (this.party.finished) this._awardParty();
  }

  stopParty() { this.party = null; this.emitRoomState(); }

  /** Succès « reine / roi de la soirée » pour les premiers (soirée d'au moins 2 jeux joués, à 2 ou plus). */
  _awardParty() {
    const { steps } = this.party;
    const ranking = this.party.ranking();
    if (steps.filter((s) => s.status === 'done').length < 2 || ranking.length < 2) return;
    for (const r of ranking.filter((x) => x.rank === 1)) {
      const p = [...this.players.values()].find((x) => x.pseudo.trim().toLowerCase() === r.pseudo.trim().toLowerCase());
      if (!p?.profileKey) continue;
      awardMatch({ partyWin: true, entries: [{ key: p.profileKey, name: p.pseudo }] }).then((res) => {
        const x = res[p.profileKey]; if (!x) return;
        p.level = x.level;
        this.emitToPlayer(p.id, 'match:progress', { ...x, party: true });
        this.emitRoomState();
      }).catch(() => {});
    }
  }

  endGame(summary) {
    try { this.gameInstance?.clearAllTimers?.(); } catch {}
    for (const id of this.guests.keys()) this.players.delete(id);
    this.broadcast('game:end', summary);
    this.gameInstance = null;
    this.gameId = null;
    this.emitRoomState();
  }
}
