import { BaseGame } from '../../core/BaseGame.js';
import { ROLES, SPECIAL_ROLES, isVillager, isWolf, listRoles, suggestComposition } from './roles.js';
import { logger } from '../../utils/logger.js';

/**
 * Loup-Garou de Thiercelieux, pensé pour jouer ensemble (même pièce ou vocal) :
 * l'appli fait le meneur de jeu — distribution, nuit rôle par rôle, annonces, votes.
 *
 * Phases publiques :
 *   DEAL → NIGHT (étapes : DUSK, CUPIDON, LOVERS, GUARD, WOLVES, WHITE_WOLF, SEER, FOX, WITCH, RAVEN, PIPER)
 *   → MORNING → [HUNTER] → [SUCCESSION] → [MAYOR_ELECTION → MAYOR_ELECTED] → DEBATE
 *   → [RUNOFF] → [TIEBREAK] → EXECUTION → [HUNTER] → [SUCCESSION] → NIGHT … → GAME_OVER
 *
 * Anti-triche : une étape de nuit est jouée dès que le rôle est dans la composition,
 * même si son détenteur est mort (durée simulée) — personne ne peut déduire qui est mort.
 */

const PACE = { rapide: 0.65, normal: 1, tranquille: 1.5 };
const STEP_MS = {
  DUSK: 6000,
  CUPIDON: 40000,
  LOVERS: 9000,
  GUARD: 30000,
  WOLVES: 60000,
  WHITE_WOLF: 30000,
  SEER: 30000,
  FOX: 30000,
  WITCH: 40000,
  RAVEN: 25000,
  PIPER: 30000,
};
const MS = {
  DEAL: 60000,
  MORNING: 8000,
  MORNING_PER_DEATH: 3000,
  HUNTER: 35000,
  SUCCESSION: 30000,
  MAYOR_ELECTION: 60000,
  MAYOR_ELECTED: 6000,
  RUNOFF: 60000,
  TIEBREAK: 30000,
  EXECUTION: 9000,
  ALL_VOTED: 10000,
};
const DEBATE_CHOICES = [60, 120, 180, 240, 300, 420, 600];

const DEFAULT_OPTIONS = {
  wolves: 2,
  roles: ['voyante', 'sorciere', 'chasseur', 'garde'],
  mayor: true,
  debateSec: 180,
  pace: 'normal',
  revealRoles: true,
  deadSeeAll: true,
  publicVotes: true,
  calm: false,        // première nuit sans victime
  guardSelf: true,    // le garde peut se protéger lui-même
  lead: 'appli',      // qui mène : l'appli (voix et chrono), 'silence' : l'appli sans voix, ou 'maitre' : le maître du jeu, qui regarde
};

const STEP_ROLE = {
  CUPIDON: 'cupidon', GUARD: 'garde', WHITE_WOLF: 'loup_blanc', SEER: 'voyante', WITCH: 'sorciere',
  FOX: 'renard', RAVEN: 'corbeau', PIPER: 'joueur_flute',
};

export class WerewolfGame extends BaseGame {
  static id = 'werewolf';
  static label = 'Loup-Garou';
  static minPlayers = 5;
  static maxPlayers = 18;
  /** Mené par quelqu'un : l'hôte passe maître du jeu à la préparation. */
  static wantsMaster(o) { return o?.lead === 'maitre'; }
  static live = ['debateSec', 'pace', 'publicVotes', 'deadSeeAll', 'guardSelf'];

  static getOptionsManifest() {
    const suggestions = {};
    for (let n = 5; n <= 18; n++) suggestions[n] = suggestComposition(n);
    return {
      defaults: DEFAULT_OPTIONS,
      roles: listRoles(),
      specialRoles: SPECIAL_ROLES,
      suggestions,
      debateChoices: DEBATE_CHOICES,
      paces: [
        { id: 'rapide', label: '⚡ Rapide' },
        { id: 'normal', label: '🌙 Normal' },
        { id: 'tranquille', label: '🕯️ Tranquille' },
      ],
    };
  }

  constructor(room, options = {}) {
    super(room, options);
    this.options = WerewolfGame.sanitize(options);
    this.gameNo = 0;
    this._reset();
  }

  static sanitize(raw) {
    const o = { ...DEFAULT_OPTIONS, ...(raw || {}) };
    const wolves = Math.max(1, Math.min(5, parseInt(o.wolves, 10) || 1));
    const roles = [...new Set(Array.isArray(o.roles) ? o.roles : [])].filter((r) => SPECIAL_ROLES.includes(r));
    const debateSec = DEBATE_CHOICES.includes(Number(o.debateSec)) ? Number(o.debateSec) : 180;
    return {
      wolves,
      roles,
      mayor: o.mayor !== false,
      debateSec,
      pace: PACE[o.pace] ? o.pace : 'normal',
      revealRoles: o.revealRoles !== false,
      deadSeeAll: o.deadSeeAll !== false,
      publicVotes: o.publicVotes !== false,
      calm: o.calm === true,
      guardSelf: o.guardSelf !== false,
      lead: ['maitre', 'silence'].includes(o.lead) ? o.lead : 'appli',
    };
  }

  _reset() {
    this.seats = [];                 // ordre autour de la table
    this.names = new Map();          // id -> { pseudo, avatar } (garde le nom des partis)
    this.assignments = new Map();
    this.alive = new Set();
    this.left = new Set();
    this.ready = new Set();
    this.night = 0;
    this.step = null;
    this.stepEndsAt = null;
    this.stepHardEnd = null;
    this.queue = [];
    this.lovers = [];
    this.guardLast = null;
    this.guardTarget = null;
    this.guardDone = false;
    this.wolfVotes = new Map();
    this.wolfTarget = null;
    this.wolfChat = [];
    this.spying = false;
    this.spiedTonight = false;
    this.wwTarget = null;
    this.wwDone = false;
    this.seerHistory = [];
    this.potions = { heal: true, kill: true };
    this.witchHeal = false;
    this.witchKill = null;
    this.witchDone = false;
    this.cupidDone = false;
    this.powersLost = false;      // l'Ancien a été tué par le village
    this.ancientHit = false;
    this.idiotRevealed = null;
    this.foxHistory = [];
    this.foxLost = false;
    this.ravenTarget = null;
    this.ravenDone = false;
    this.charmed = new Set();
    this.piperDone = false;
    this.mayorId = null;
    this.mayorElectionDone = false;
    this.mayorVotes = new Map();
    this.votes = new Map();
    this.voteRound = 'main';
    this.candidates = null;
    this.allVotedAt = null;
    this.tally = null;
    this.execution = null;
    this.morning = null;
    this.deathLog = [];
    this.pendingHunters = [];
    this.pendingSuccession = null;
    this.hunterId = null;
    this.successionFrom = null;
    this.log = [];
    this.secret = [];
    this.result = null;
  }

  // ───────── Mise en place ─────────
  start() {
    this.clearAllTimers();
    this._reset();
    this.gameNo += 1;
    const players = this.playerIds;
    const impossible = () => { const { wolves: w, roles: r } = this.options; const cards = w + (r.includes('loup_blanc') ? 1 : 0); return cards + r.filter((x) => x !== 'loup_blanc').length > players.length || cards >= players.length - cards; };
    // quelqu'un est passé spectateur ou est parti depuis le choix des rôles : on prend la composition conseillée
    if (players.length >= WerewolfGame.minPlayers && impossible()) {
      Object.assign(this.options, suggestComposition(players.length));
      this.room.broadcast('room:notice', { message: `Rôles adaptés à ${players.length} joueurs.` });
    }
    const { wolves, roles } = this.options;
    if (players.length < WerewolfGame.minPlayers || impossible()) {
      this.room.broadcast('error', { code: 'BAD_COMPOSITION', message: 'Composition impossible pour ce nombre de joueurs.' });
      this.room.endGame({ aborted: true });
      return;
    }
    const deck = [...Array(wolves).fill('loup_garou'), ...roles];
    while (deck.length < players.length) deck.push('villageois');
    const shuffled = this.shuffle(deck);
    this.seats = this.shuffle(players);
    this.seats.forEach((id, i) => {
      this.assignments.set(id, shuffled[i]);
      this.alive.add(id);
      const p = this.room.players.get(id);
      this.names.set(id, { pseudo: p?.pseudo || '?', avatar: p?.avatar });
    });
    logger.info({ room: this.room.code, options: this.options }, 'Werewolf started');
    this._setTimed('DEAL', MS.DEAL, () => this._beginNight());
  }

  _composition() {
    const counts = {};
    for (const r of this.assignments.values()) counts[r] = (counts[r] || 0) + 1;
    return counts;
  }
  _hasRole(role) { return [...this.assignments.values()].includes(role); }
  /** Détenteurs encore capables d'agir (l'Ancien tué par le village ôte les pouvoirs des villageois). */
  _active(role) {
    if (this.powersLost && isVillager(role)) return [];
    if (role === 'renard' && this.foxLost) return [];
    return this._holders(role);
  }
  _canVote(id) { return this.alive.has(id) && id !== this.idiotRevealed; }
  /** Voisins vivants d'un joueur autour de la table. */
  _neighbours(id) {
    const ring = this.seats.filter((x) => x === id || this.alive.has(x));
    const i = ring.indexOf(id);
    if (i < 0 || ring.length < 2) return [];
    return [...new Set([ring[(i - 1 + ring.length) % ring.length], ring[(i + 1) % ring.length]])].filter((x) => x !== id);
  }
  _holders(role) { return [...this.alive].filter((id) => this.assignments.get(id) === role); }
  _aliveWolves() { return [...this.alive].filter((id) => isWolf(this.assignments.get(id))); }
  _pace(ms) { return Math.round(ms * PACE[this.options.pace]); }

  /** Le maître du jeu lit les phrases et passe lui-même à la suite : aucune étape ne s'enchaîne seule. */
  get led() { return this.options.lead === 'maitre' && !!this.gm && this.room.masterSees !== false && this.room.masterHere !== false; }

  /**
   * Le meneur est parti, son téléphone a décroché, ou il ne veut plus voir les rôles : l'appli reprend
   * la main sur l'étape en cours. S'il revient, elle la lui rend.
   */
  onHostChanged() {
    if (!this._stepFn || ['INIT', 'GAME_OVER'].includes(this.phase)) return;
    if (this.led === !this.stepEndsAt) return;
    if (this.led) { this.clearAllTimers(); this.stepEndsAt = null; this.stepHardEnd = null; this.allVotedAt = null; return; }
    const done = this.stepDone; const ms = this.phase === 'DEBATE' ? Math.max(30000, (this.debateEndsAt || 0) - Date.now()) : 30000;
    this.debateEndsAt = null;
    this.stepEndsAt = this.stepHardEnd = Date.now() + ms;
    this.setTimer(ms, this._stepFn);
    this.stepDone = done;
  }

  _setTimed(phase, ms, fn) {
    this.clearAllTimers();
    this._stepFn = fn;
    this.stepDone = ['MORNING', 'EXECUTION', 'MAYOR_ELECTED'].includes(phase) || (phase === 'NIGHT' && ['DUSK', 'LOVERS'].includes(this.step));
    if (this.led) {
      this.stepEndsAt = null; this.stepHardEnd = null;
      this.debateEndsAt = phase === 'DEBATE' ? Date.now() + ms : null; // indicatif : c'est lui qui ferme le vote
      return this.setPhase(phase);
    }
    this.debateEndsAt = null;
    this.stepEndsAt = Date.now() + ms;
    this.stepHardEnd = this.stepEndsAt;
    this.setTimer(ms, fn);
    this.setPhase(phase);
  }

  /** Raccourcit l'étape en cours (action terminée) sans jamais la rallonger. */
  _endSoon(ms, fn = this._stepFn) {
    this.stepDone = true;
    if (this.led) return;
    const at = Date.now() + ms;
    if (this.stepEndsAt && at >= this.stepEndsAt) return;
    this.clearAllTimers();
    this.stepEndsAt = at;
    this.setTimer(ms, fn);
  }

  /** Revient à l'échéance d'origine (ex. : les loups ne sont plus d'accord). */
  _restoreEnd(fn = this._stepFn) {
    this.stepDone = false;
    if (!this.stepHardEnd || this.stepEndsAt === this.stepHardEnd) return;
    this.clearAllTimers();
    this.stepEndsAt = this.stepHardEnd;
    this.setTimer(Math.max(500, this.stepHardEnd - Date.now()), fn);
  }

  // ───────── Nuit ─────────
  _beginNight() {
    this.night += 1;
    this.wolfVotes.clear();
    this.wolfTarget = null;
    this.wolfChat = [];
    this.spying = false;
    this.spiedTonight = false;
    this.wwTarget = null;
    this.wwDone = false;
    this.guardTarget = null;
    this.guardDone = false;
    this.witchHeal = false;
    this.witchKill = null;
    this.witchDone = false;
    this.ravenTarget = null;
    this.ravenDone = false;
    this.piperDone = false;
    this.execution = null;
    this.tally = null;
    this.morning = null;

    const q = ['DUSK'];
    if (this.night === 1 && this._hasRole('cupidon')) q.push('CUPIDON', 'LOVERS');
    if (this._hasRole('garde')) q.push('GUARD');
    if (!(this.options.calm && this.night === 1)) q.push('WOLVES');
    if (this._hasRole('loup_blanc') && this.night % 2 === 0) q.push('WHITE_WOLF');
    if (this._hasRole('voyante')) q.push('SEER');
    if (this._hasRole('renard')) q.push('FOX');
    if (this._hasRole('sorciere')) q.push('WITCH');
    if (this._hasRole('corbeau')) q.push('RAVEN');
    if (this._hasRole('joueur_flute')) q.push('PIPER');
    this.queue = q;
    this.log.push({ k: 'night', n: this.night });
    this._nextStep();
  }

  _nextStep() {
    const step = this.queue.shift();
    if (!step) return this._dawn();
    if (step === 'LOVERS' && this.lovers.length !== 2) return this._nextStep();
    // Sa carte a été montrée à tous : l'appeler ne trompe plus personne, on gagne du temps
    if (this.options.revealRoles && STEP_ROLE[step] && !this._holders(STEP_ROLE[step]).length) return this._nextStep();
    this.step = step;
    let ms = this._pace(STEP_MS[step]);
    if (step === 'DUSK' || step === 'LOVERS') ms = STEP_MS[step];
    const role = STEP_ROLE[step];
    if (role && this._active(role).length === 0) {
      // Rôle mort : on fait semblant (durée crédible) pour ne rien trahir
      ms = this._pace(7000 + Math.floor(Math.random() * 8000));
    }
    this._setTimed('NIGHT', ms, () => this._endStep());
  }

  _endStep() {
    this.clearAllTimers();
    if (this.step === 'WOLVES') this._resolveWolves();
    if (this.step === 'WITCH') this.witchDone = true;
    this._nextStep();
  }

  _resolveWolves() {
    const tally = new Map();
    for (const t of this.wolfVotes.values()) if (t) tally.set(t, (tally.get(t) || 0) + 1);
    const tops = this._tops(tally);
    this.wolfTarget = tops.length ? this.pickRandom(tops) : null;
    this.spying = false;
    this.secret.push({ n: this.night, k: 'wolves', id: this.wolfTarget });
  }

  _tops(tally) {
    let max = 0; let tops = [];
    for (const [id, c] of tally) {
      if (c > max) { max = c; tops = [id]; } else if (c === max) tops.push(id);
    }
    return tops;
  }

  _dawn() {
    this.step = null;
    this.guardLast = this.guardTarget;
    const victims = [];
    const t = this.wolfTarget;
    if (t && this.alive.has(t)) {
      if (this.guardTarget === t) this.secret.push({ n: this.night, k: 'guarded', id: t });
      else if (this.witchHeal) { /* sauvé par la sorcière (déjà noté) */ }
      else if (this.assignments.get(t) === 'ancien' && !this.ancientHit && !this.powersLost) {
        this.ancientHit = true;
        this.secret.push({ n: this.night, k: 'ancient', id: t });
      } else victims.push({ id: t, cause: 'wolves' });
    }
    if (this.wwTarget) victims.push({ id: this.wwTarget, cause: 'white_wolf' });
    if (this.witchKill) victims.push({ id: this.witchKill, cause: 'witch' });
    const deaths = this._kill(victims);
    this.morning = { night: this.night, deaths: deaths.map((d) => this._publicDeath(d)), bear: this._bear() };
    this.log.push({ k: 'dawn', n: this.night, deaths: this.morning.deaths, bear: this.morning.bear });
    this._setTimed('MORNING', MS.MORNING + MS.MORNING_PER_DEATH * deaths.length, () => this._aftermath(() => this._afterMorning()));
  }

  /** L'ours grogne-t-il ce matin ? null si le montreur d'ours n'est pas dans la partie. */
  _bear() {
    if (!this._hasRole('montreur_ours')) return null;
    return this._active('montreur_ours').some((id) => this._neighbours(id).some((x) => isWolf(this.assignments.get(x))));
  }

  _publicDeath(d) {
    return {
      id: d.id,
      role: this.options.revealRoles ? d.role : null,
      cause: d.cause === 'love' || d.cause === 'hunter' || d.cause === 'vote' || d.cause === 'left' ? d.cause : null,
    };
  }

  _afterMorning() {
    if (this.options.mayor && !this.mayorElectionDone) {
      this.mayorVotes.clear();
      return this._setTimed('MAYOR_ELECTION', MS.MAYOR_ELECTION, () => this._resolveMayor());
    }
    this._startDebate();
  }

  // ───────── Morts ─────────
  /** Tue une liste de joueurs (et l'amoureux en cascade). Renvoie les morts effectives. */
  _kill(list) {
    const out = [];
    const queue = [...list];
    while (queue.length) {
      const { id, cause } = queue.shift();
      if (!this.alive.has(id)) continue;
      this.alive.delete(id);
      const role = this.assignments.get(id);
      const d = { id, role, cause, n: this.night, day: this.phase !== 'NIGHT' && this.phase !== 'MORNING' };
      this.deathLog.push(d);
      out.push(d);
      if (this.lovers.includes(id)) {
        const other = this.lovers.find((x) => x !== id);
        if (other && this.alive.has(other)) queue.push({ id: other, cause: 'love' });
      }
      if (role === 'ancien' && ['vote', 'witch', 'hunter'].includes(cause) && !this.powersLost) {
        this.powersLost = true;
        this.log.push({ k: 'curse', id });
      }
      if (role === 'chasseur' && cause !== 'left' && !this.powersLost) this.pendingHunters.push(id);
      if (id === this.mayorId) {
        this.mayorId = null;
        if (cause !== 'left') this.pendingSuccession = id;
      }
    }
    return out;
  }

  /** Après des morts : tir du chasseur, succession du maire, puis victoire ou suite. */
  _aftermath(next) {
    if (this._checkWin()) return this._gameOver();
    if (this.pendingHunters.length) {
      this.hunterId = this.pendingHunters.shift();
      return this._setTimed('HUNTER', MS.HUNTER, () => {
        this.log.push({ k: 'hunter', by: this.hunterId, id: null });
        this.hunterId = null;
        this._aftermath(next);
      });
    }
    if (this.pendingSuccession) {
      this.successionFrom = this.pendingSuccession;
      this.pendingSuccession = null;
      if (![...this.alive].some((id) => id !== this.successionFrom)) return next();
      return this._setTimed('SUCCESSION', MS.SUCCESSION, () => {
        this._setMayor(this.pickRandom([...this.alive].filter((id) => id !== this.successionFrom)), 'succession');
        this.successionFrom = null;
        this._aftermath(next);
      });
    }
    next();
  }

  _setMayor(id, how) {
    this.mayorId = id;
    this.log.push({ k: 'mayor', id, how, from: how === 'succession' ? this.successionFrom : null });
  }

  // ───────── Victoire ─────────
  _checkWin() {
    const alive = [...this.alive];
    if (alive.length === 0) { this.result = { winner: 'nobody', winners: [] }; return true; }
    const piper = this._holders('joueur_flute')[0];
    if (piper && alive.every((id) => id === piper || this.charmed.has(id))) {
      this.result = { winner: 'piper', winners: [piper] };
      return true;
    }
    const [a, b] = this.lovers;
    const mixed = this.lovers.length === 2 && isWolf(this.assignments.get(a)) !== isWolf(this.assignments.get(b));
    if (mixed && alive.length === 2 && alive.includes(a) && alive.includes(b)) {
      this.result = { winner: 'lovers', winners: [a, b] };
      return true;
    }
    if (alive.length === 1 && this.assignments.get(alive[0]) === 'loup_blanc') {
      this.result = { winner: 'white_wolf', winners: alive };
      return true;
    }
    const wolves = alive.filter((id) => isWolf(this.assignments.get(id)));
    if (wolves.length === 0) {
      this.result = { winner: 'village', winners: this.seats.filter((id) => isVillager(this.assignments.get(id))) };
      return true;
    }
    const others = alive.length - wolves.length;
    // Le loup blanc doit encore éliminer la meute : pas de victoire des loups tant qu'il vit
    if (wolves.some((id) => this.assignments.get(id) === 'loup_blanc')) return false;
    if (others === 0 || (wolves.length >= others && !this._villageCanComeBack(wolves.length, others))) {
      this.result = { winner: 'wolves', winners: this.seats.filter((id) => this.assignments.get(id) === 'loup_garou') };
      return true;
    }
    return false;
  }

  /**
   * Les loups sont aussi nombreux que les autres : la partie est jouée d'avance…
   * sauf si le village a encore un moyen de renverser la situation.
   */
  _villageCanComeBack(wolves, others) {
    const has = (role) => this._active(role).length > 0;
    if (has('chasseur')) return true;
    if (has('sorciere') && this.potions.kill) return true;
    if (this.mayorId && this.alive.has(this.mayorId) && !isWolf(this.assignments.get(this.mayorId)) && wolves === others) return true;
    if (this.lovers.length === 2 && this.lovers.every((id) => this.alive.has(id))) return true;
    return false;
  }

  _gameOver() {
    this.clearAllTimers();
    this.step = null;
    this.stepEndsAt = null;
    this.hunterId = null;
    this.successionFrom = null;
    logger.info({ room: this.room.code, result: this.result?.winner, nights: this.night }, 'Werewolf over');
    this.setPhase('GAME_OVER');
  }

  // ───────── Jour ─────────
  _resolveMayor() {
    this.clearAllTimers();
    const tally = new Map();
    for (const t of this.mayorVotes.values()) tally.set(t, (tally.get(t) || 0) + 1);
    let tops = this._tops(tally).filter((id) => this.alive.has(id));
    if (!tops.length) tops = [...this.alive];
    this.mayorElectionDone = true;
    this._setMayor(this.pickRandom(tops), tops.length > 1 && tally.size ? 'draw' : 'vote');
    this.tally = Object.fromEntries(tally);
    this._setTimed('MAYOR_ELECTED', MS.MAYOR_ELECTED, () => this._startDebate());
  }

  _startDebate() {
    this.votes.clear();
    this.voteRound = 'main';
    this.candidates = null;
    this.allVotedAt = null;
    this.tally = null;
    this._setTimed('DEBATE', this.options.debateSec * 1000, () => this._closeVote());
  }

  _weightedTally() {
    const tally = new Map();
    for (const [voter, target] of this.votes) {
      if (!target || target === 'none' || !this._canVote(voter)) continue;
      tally.set(target, (tally.get(target) || 0) + (voter === this.mayorId ? 2 : 1));
    }
    // Le corbeau : deux voix d'office, au premier tour seulement
    if (this.voteRound === 'main' && this.ravenTarget && this.alive.has(this.ravenTarget)) {
      tally.set(this.ravenTarget, (tally.get(this.ravenTarget) || 0) + 2);
    }
    return tally;
  }

  _closeVote() {
    this.clearAllTimers();
    const tally = this._weightedTally();
    this.tally = Object.fromEntries(tally);
    const tops = this._tops(tally);
    if (tops.length === 1) return this._execute(tops[0], false);
    if (tops.length === 0) return this._execute(null, false);
    if (this.voteRound === 'main') {
      this.voteRound = 'runoff';
      this.candidates = tops;
      this.votes.clear();
      this.allVotedAt = null;
      return this._setTimed('RUNOFF', this._pace(MS.RUNOFF), () => this._closeVote());
    }
    this.candidates = tops;
    if (this.mayorId && this.alive.has(this.mayorId)) {
      return this._setTimed('TIEBREAK', MS.TIEBREAK, () => this._execute(null, true));
    }
    this._execute(null, true);
  }

  _execute(id, tie) {
    this.clearAllTimers();
    let deaths = [];
    const spared = !!id && this.assignments.get(id) === 'idiot' && this.idiotRevealed !== id && !this.powersLost;
    if (spared) {
      this.idiotRevealed = id;
      if (id === this.mayorId) { this.mayorId = null; this.pendingSuccession = id; }
    } else if (id) deaths = this._kill([{ id, cause: 'vote' }]);
    this.execution = {
      id,
      spared,
      role: id && (spared || this.options.revealRoles) ? this.assignments.get(id) : null,
      tie,
      tally: this.tally,
      also: deaths.filter((d) => d.id !== id).map((d) => this._publicDeath(d)),
    };
    this.log.push({ k: 'vote', n: this.night, id, role: this.execution.role, tie, spared, also: this.execution.also });
    this._setTimed('EXECUTION', MS.EXECUTION, () => this._aftermath(() => this._beginNight()));
  }

  onPresence() {
    if (this.phase === 'DEAL') this._checkAllReady();
    else if (this.phase === 'DEBATE' || this.phase === 'RUNOFF') this._checkAllVoted();
    this.room.emitGameState();
  }

  _checkAllVoted() {
    const voters = [...this.alive].filter((id) => this._canVote(id) && this.room.players.get(id)?.connected !== false);
    const all = voters.length > 0 && voters.every((id) => this.votes.has(id));
    if (all && !this.allVotedAt) {
      this.allVotedAt = this.led ? null : Date.now();
      this._endSoon(MS.ALL_VOTED, () => this._closeVote());
    } else if (!all && (this.allVotedAt || this.stepDone)) {
      this.allVotedAt = null;
      this._restoreEnd(() => this._closeVote());
    }
  }

  // ───────── Hooks room ─────────
  onPlayerJoinedMidGame() { this.onHostChanged(); this.room.emitGameState(); }

  onPlayerLeft(playerId) {
    this.onHostChanged();
    if (!this.assignments.has(playerId) || this.phase === 'GAME_OVER') return this.room.emitGameState();
    this.left.add(playerId);
    this.ready.delete(playerId);
    if (this.alive.has(playerId)) {
      const deaths = this._kill([{ id: playerId, cause: 'left' }]);
      this.log.push({ k: 'left', id: playerId, role: this.assignments.get(playerId), also: deaths.filter((d) => d.id !== playerId).map((d) => this._publicDeath(d)) });
      if (this._checkWin()) return this._gameOver();
    }
    if (this.phase === 'HUNTER' && this.hunterId === playerId) {
      this.hunterId = null;
      return this._aftermath(this._nextAfterDeaths());
    }
    if (this.phase === 'DEAL') return this._checkAllReady();
    if (this.phase === 'DEBATE' || this.phase === 'RUNOFF') this._checkAllVoted();
    if (this.phase === 'NIGHT' && this.step === 'WOLVES') this._checkWolvesDone();
    this.room.emitGameState();
  }

  isMuted(playerId) {
    if (this.phase === 'GAME_OVER' || this.phase === 'DEAL') return false;
    if (!this.alive.has(playerId)) return true;
    return this.phase === 'NIGHT';
  }

  // ───────── Actions ─────────
  handleAction(playerId, type, payload = {}) {
    const isHost = this.room.canLead(playerId);
    switch (type) {
      case 'ready':       return this._onReady(playerId);
      case 'cupid':       return this._onCupid(playerId, payload);
      case 'guard':       return this._onGuard(playerId, payload);
      case 'wolfVote':    return this._onWolfVote(playerId, payload);
      case 'wolfChat':    return this._onWolfChat(playerId, payload);
      case 'spy':         return this._onSpy(playerId, payload);
      case 'whiteWolf':   return this._onWhiteWolf(playerId, payload);
      case 'seer':        return this._onSeer(playerId, payload);
      case 'fox':         return this._onFox(playerId, payload);
      case 'raven':       return this._onRaven(playerId, payload);
      case 'piper':       return this._onPiper(playerId, payload);
      case 'witch':       return this._onWitch(playerId, payload);
      case 'hunter':      return this._onHunter(playerId, payload);
      case 'succession':  return this._onSuccession(playerId, payload);
      case 'mayorVote':   return this._onMayorVote(playerId, payload);
      case 'vote':        return this._onVote(playerId, payload);
      case 'tiebreak':    return this._onTiebreak(playerId, payload);
      case 'skip':        return isHost && (playerId === this.room.hostId || !['DEBATE', 'RUNOFF'].includes(this.phase)) ? this._onSkip() : this._notHost(playerId);
      case 'restart':     return isHost ? (this.phase === 'GAME_OVER' && this.start()) : this._notHost(playerId);
      case 'endGame':
        if (!isHost) return this._notHost(playerId);
        this.cleanup();
        return this.room.endGame({ game: 'werewolf', winner: this.result?.winner, nights: this.night });
      default:
        return this._error(playerId, 'UNKNOWN_ACTION', `Action inconnue : ${type}`);
    }
  }

  _actor(playerId, step, role) {
    if (this.phase !== 'NIGHT' || this.step !== step) return false;
    return this._active(role).includes(playerId);
  }
  _target(payload) {
    const id = payload?.targetId == null ? null : String(payload.targetId);
    return id && this.alive.has(id) ? id : null;
  }

  _onReady(playerId) {
    if (this.phase !== 'DEAL' || !this.assignments.has(playerId)) return;
    this.ready.add(playerId);
    this._checkAllReady();
    this.room.emitGameState();
  }

  _checkAllReady() {
    const needed = this.seats.filter((id) => this.room.players.get(id)?.connected !== false && !this.left.has(id));
    if (needed.every((id) => this.ready.has(id))) this._endSoon(1500, () => this._beginNight());
  }

  _onCupid(playerId, payload) {
    if (!this._actor(playerId, 'CUPIDON', 'cupidon') || this.cupidDone) return;
    const ids = Array.isArray(payload?.targetIds) ? [...new Set(payload.targetIds.map(String))] : [];
    if (ids.length !== 2 || !ids.every((id) => this.alive.has(id))) return this._error(playerId, 'BAD_TARGETS', 'Choisis deux joueurs différents.');
    this.lovers = ids;
    this.cupidDone = true;
    this.secret.push({ n: this.night, k: 'cupid', ids });
    this._endSoon(2500, () => this._endStep());
    this.room.emitGameState();
  }

  _onGuard(playerId, payload) {
    if (!this._actor(playerId, 'GUARD', 'garde') || this.guardDone) return;
    const id = this._target(payload);
    if (!id) return this._error(playerId, 'BAD_TARGET', 'Joueur invalide.');
    if (id === playerId && !this.options.guardSelf) return this._error(playerId, 'NOT_SELF', 'Dans cette partie, le garde ne peut pas se protéger lui-même.');
    if (id === this.guardLast) return this._error(playerId, 'SAME_TARGET', 'Tu as déjà protégé ce joueur la nuit dernière.');
    this.guardTarget = id;
    this.guardDone = true;
    this.secret.push({ n: this.night, k: 'guard', id });
    this._endSoon(2500, () => this._endStep());
    this.room.emitGameState();
  }

  _onWolfVote(playerId, payload) {
    if (this.phase !== 'NIGHT' || this.step !== 'WOLVES') return;
    if (!this.alive.has(playerId) || !isWolf(this.assignments.get(playerId))) return;
    const id = payload?.targetId == null ? null : this._target(payload);
    if (payload?.targetId != null && !id) return this._error(playerId, 'BAD_TARGET', 'Joueur invalide.');
    if (id && isWolf(this.assignments.get(id))) return this._error(playerId, 'CANNOT_TARGET_WOLF', 'Pas un membre de la meute !');
    if (id) this.wolfVotes.set(playerId, id); else this.wolfVotes.delete(playerId);
    this._checkWolvesDone();
    this.room.emitGameState();
  }

  _checkWolvesDone() {
    const wolves = this._aliveWolves();
    const targets = wolves.map((id) => this.wolfVotes.get(id));
    const unanimous = wolves.length > 0 && targets.every((t) => t && t === targets[0]);
    if (unanimous) this._endSoon(4000, () => this._endStep());
    else this._restoreEnd(() => this._endStep());
  }

  _onWolfChat(playerId, payload) {
    if (this.phase !== 'NIGHT' || this.step !== 'WOLVES') return;
    if (!this.alive.has(playerId) || !isWolf(this.assignments.get(playerId))) return;
    const text = String(payload?.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
    if (!text) return;
    this.wolfChat.push({ from: playerId, text, at: Date.now() });
    if (this.wolfChat.length > 60) this.wolfChat.shift();
    this.room.emitGameState();
  }

  _onSpy(playerId, payload) {
    if (!this._actor(playerId, 'WOLVES', 'petite_fille')) return;
    this.spying = !!payload?.on;
    if (this.spying && !this.spiedTonight) {
      this.spiedTonight = true;
      this.secret.push({ n: this.night, k: 'spy', by: playerId });
    }
    this.room.emitGameState();
  }

  _onWhiteWolf(playerId, payload) {
    if (!this._actor(playerId, 'WHITE_WOLF', 'loup_blanc') || this.wwDone) return;
    const id = payload?.targetId == null ? null : this._target(payload);
    if (payload?.targetId != null) {
      if (!id || this.assignments.get(id) !== 'loup_garou') return this._error(playerId, 'MUST_TARGET_WOLF', 'Tu ne peux dévorer qu\'un loup-garou.');
      this.wwTarget = id;
      this.secret.push({ n: this.night, k: 'ww', id });
    }
    this.wwDone = true;
    this._endSoon(2500, () => this._endStep());
    this.room.emitGameState();
  }

  _onSeer(playerId, payload) {
    if (!this._actor(playerId, 'SEER', 'voyante')) return;
    if (this.seerHistory.some((h) => h.n === this.night)) return;
    const id = this._target(payload);
    if (!id || id === playerId) return this._error(playerId, 'BAD_TARGET', 'Choisis un autre joueur.');
    const role = this.assignments.get(id);
    this.seerHistory.push({ n: this.night, id, role });
    this.secret.push({ n: this.night, k: 'seer', id, role });
    this._endSoon(6000, () => this._endStep());
    this.room.emitGameState();
  }

  _onWitch(playerId, payload) {
    if (!this._actor(playerId, 'WITCH', 'sorciere') || this.witchDone) return;
    const heal = !!payload?.heal;
    const kill = payload?.killId == null ? null : String(payload.killId);
    if (heal && (!this.potions.heal || !this.wolfTarget)) return this._error(playerId, 'NO_POTION', 'Potion de vie indisponible.');
    if (kill && (!this.potions.kill || !this.alive.has(kill) || kill === playerId)) return this._error(playerId, 'NO_POTION', 'Potion de mort impossible sur ce joueur.');
    if (heal) {
      this.potions.heal = false;
      this.witchHeal = true;
      this.secret.push({ n: this.night, k: 'heal', id: this.wolfTarget });
    }
    if (kill) {
      this.potions.kill = false;
      this.witchKill = kill;
      this.secret.push({ n: this.night, k: 'poison', id: kill });
    }
    this.witchDone = true;
    this._endSoon(2500, () => this._endStep());
    this.room.emitGameState();
  }

  _onFox(playerId, payload) {
    if (!this._actor(playerId, 'FOX', 'renard') || this.foxHistory.some((h) => h.n === this.night)) return;
    if (payload?.targetId == null) {
      this.foxHistory.push({ n: this.night, ids: [], wolf: null });
      this._endSoon(1500, () => this._endStep());
      return this.room.emitGameState();
    }
    const id = this._target(payload);
    if (!id) return this._error(playerId, 'BAD_TARGET', 'Joueur invalide.');
    const ids = [id, ...this._neighbours(id)];
    const wolf = ids.some((x) => isWolf(this.assignments.get(x)));
    this.foxHistory.push({ n: this.night, ids, wolf });
    this.secret.push({ n: this.night, k: 'fox', ids, wolf });
    if (!wolf) this.foxLost = true;
    this._endSoon(6000, () => this._endStep());
    this.room.emitGameState();
  }

  _onRaven(playerId, payload) {
    if (!this._actor(playerId, 'RAVEN', 'corbeau') || this.ravenDone) return;
    if (payload?.targetId != null) {
      const id = this._target(payload);
      if (!id || id === playerId) return this._error(playerId, 'BAD_TARGET', 'Choisis un autre joueur.');
      this.ravenTarget = id;
      this.secret.push({ n: this.night, k: 'raven', id });
    }
    this.ravenDone = true;
    this._endSoon(2500, () => this._endStep());
    this.room.emitGameState();
  }

  _onPiper(playerId, payload) {
    if (!this._actor(playerId, 'PIPER', 'joueur_flute') || this.piperDone) return;
    const free = [...this.alive].filter((id) => id !== playerId && !this.charmed.has(id));
    const ids = Array.isArray(payload?.targetIds) ? [...new Set(payload.targetIds.map(String))] : [];
    if (ids.length !== Math.min(2, free.length) || !ids.every((id) => free.includes(id))) {
      return this._error(playerId, 'BAD_TARGETS', 'Choisis deux joueurs pas encore envoûtés.');
    }
    ids.forEach((id) => this.charmed.add(id));
    this.secret.push({ n: this.night, k: 'charm', ids });
    this.piperDone = true;
    this._endSoon(2500, () => this._endStep());
    this.room.emitGameState();
  }

  _onHunter(playerId, payload) {
    if (this.phase !== 'HUNTER' || this.hunterId !== playerId) return;
    const id = this._target(payload);
    if (!id) return this._error(playerId, 'BAD_TARGET', 'Joueur invalide.');
    this.clearAllTimers();
    const deaths = this._kill([{ id, cause: 'hunter' }]);
    this.log.push({ k: 'hunter', by: playerId, id, role: this.options.revealRoles ? this.assignments.get(id) : null, also: deaths.filter((d) => d.id !== id).map((d) => this._publicDeath(d)) });
    this.room.broadcast('game:event', { type: 'hunterShot', payload: { hunterId: playerId, targetId: id } });
    this.hunterId = null;
    const next = this._nextAfterDeaths();
    this._aftermath(next);
  }

  /** Après une mort le jour (exécution) on va à la nuit ; après le matin on va au débat. */
  _nextAfterDeaths() {
    const fromMorning = this.execution === null && this.morning !== null;
    return fromMorning ? () => this._afterMorning() : () => this._beginNight();
  }

  _onSuccession(playerId, payload) {
    if (this.phase !== 'SUCCESSION' || this.successionFrom !== playerId) return;
    const id = this._target(payload);
    if (!id || id === playerId) return this._error(playerId, 'BAD_TARGET', 'Joueur invalide.');
    this._setMayor(id, 'succession');
    this.successionFrom = null;
    this._aftermath(this._nextAfterDeaths());
  }

  _onMayorVote(playerId, payload) {
    if (this.phase !== 'MAYOR_ELECTION' || !this.alive.has(playerId)) return;
    const id = this._target(payload);
    if (!id) return;
    this.mayorVotes.set(playerId, id);
    const voters = [...this.alive].filter((x) => this.room.players.get(x)?.connected !== false);
    if (voters.every((x) => this.mayorVotes.has(x))) this._endSoon(3000, () => this._resolveMayor());
    this.room.emitGameState();
  }

  _onVote(playerId, payload) {
    if ((this.phase !== 'DEBATE' && this.phase !== 'RUNOFF') || !this._canVote(playerId)) return;
    const raw = payload?.targetId;
    if (raw === null || raw === undefined) {
      this.votes.delete(playerId);
    } else if (raw === 'none') {
      this.votes.set(playerId, 'none');
    } else {
      const id = this._target(payload);
      if (!id || id === playerId) return this._error(playerId, 'BAD_TARGET', 'Vote invalide.');
      if (this.candidates && !this.candidates.includes(id)) return this._error(playerId, 'BAD_TARGET', 'Vote seulement pour un des ex-æquo.');
      this.votes.set(playerId, id);
    }
    this._checkAllVoted();
    this.room.emitGameState();
  }

  _onTiebreak(playerId, payload) {
    if (this.phase !== 'TIEBREAK' || playerId !== this.mayorId) return;
    const id = this._target(payload);
    if (!id || !this.candidates.includes(id)) return;
    this._execute(id, true);
  }

  /** L'hôte accélère : clôt le débat, ou passe une annonce / la distribution. */
  _onSkip() {
    if (this.led) return this.phase === 'GAME_OVER' ? undefined : this._stepFn?.();
    if (this.phase === 'DEBATE' || this.phase === 'RUNOFF') return this._closeVote();
    if (['DEAL', 'MORNING', 'EXECUTION', 'MAYOR_ELECTED'].includes(this.phase)) {
      this._endSoon(800);
      this.room.emitGameState();
    }
  }

  // ───────── États ─────────
  _name(id) { return this.room.players.get(id) || this.names.get(id) || {}; }

  getPublicState() {
    const over = this.phase === 'GAME_OVER';
    const players = this.seats.map((id) => {
      const p = this._name(id);
      const alive = this.alive.has(id);
      const death = this.deathLog.find((d) => d.id === id);
      return {
        id,
        pseudo: p.pseudo,
        avatar: p.avatar,
        alive,
        connected: this.room.players.get(id)?.connected ?? false,
        left: this.left.has(id),
        role: over || id === this.idiotRevealed || (!alive && this.options.revealRoles) ? this.assignments.get(id) : null,
        deathNight: death ? death.n : null,
        mayor: id === this.mayorId,
        noVote: id === this.idiotRevealed,
      };
    });
    const s = {
      phase: this.phase,
      gameNo: this.gameNo,
      night: this.night,
      step: this.phase === 'NIGHT' ? this.step : null,
      stepEndsAt: this.stepEndsAt ?? this.debateEndsAt ?? null,
      led: this.led,
      players,
      composition: this._composition(),
      options: { ...this.options, lead: this.led ? 'maitre' : this.options.lead === 'silence' ? 'silence' : 'appli' },
      mayorId: this.mayorId,
      powersLost: this.powersLost,
      raven: ['NIGHT', 'DEAL'].includes(this.phase) ? null : this.ravenTarget,
      log: this.log,
    };
    switch (this.phase) {
      case 'DEAL':
        s.readyIds = [...this.ready];
        break;
      case 'MORNING':
        s.morning = this.morning;
        break;
      case 'HUNTER':
        s.hunterId = this.hunterId;
        break;
      case 'SUCCESSION':
        s.successionFrom = this.successionFrom;
        break;
      case 'MAYOR_ELECTION':
        s.mayorVotes = Object.fromEntries(this.mayorVotes);
        break;
      case 'MAYOR_ELECTED':
        s.tally = this.tally;
        break;
      case 'DEBATE':
      case 'RUNOFF':
        s.votedIds = [...this.votes.keys()];
        if (this.options.publicVotes) s.votes = Object.fromEntries(this.votes);
        s.candidates = this.candidates;
        s.allVotedAt = this.allVotedAt;
        s.lastTally = this.phase === 'RUNOFF' ? this.tally : null;
        break;
      case 'TIEBREAK':
        s.candidates = this.candidates;
        s.lastTally = this.tally;
        break;
      case 'EXECUTION':
        s.execution = this.execution;
        break;
      case 'GAME_OVER':
        s.result = this.result;
        s.lovers = this.lovers;
        s.charmed = [...this.charmed];
        s.secret = this.secret;
        s.deaths = this.deathLog.map((d) => ({ id: d.id, cause: d.cause, n: d.n, day: d.day }));
        break;
      default:
    }
    return s;
  }

  /** Le maître du jeu qui anime connaît tous les rôles. */
  getMasterState() {
    if (this.phase === 'GAME_OVER') return {};
    const by = new Map();
    for (const id of this.seats) { const r = ROLES[this.assignments.get(id)]; if (r) by.set(r, [...(by.get(r) || []), `${this._name(id).pseudo}${this.alive.has(id) ? '' : ' (mort)'}`]); }
    return { gmInfo: [...by].map(([r, l]) => ({ label: `${r.icon} ${r.label}`, text: l.join(', ') })), ...(this.led ? { led: this._ledState() } : {}) };
  }

  /** Ce que voit le meneur : qui est réveillé, ce qu'il a choisi, et si on peut passer à la suite. */
  _ledState() {
    const n = (id) => this._name(id).pseudo; const l = (ids) => (ids.length < 2 ? ids.map(n).join('') : `${ids.slice(0, -1).map(n).join(', ')} et ${n(ids.at(-1))}`);
    const say = (info, done = this.stepDone) => ({ info, done });
    const waiting = (ids, has) => { const miss = ids.filter((id) => !has(id) && this.room.players.get(id)?.connected !== false); return miss.length ? `On attend ${miss.length > 4 ? `${miss.length} joueurs` : l(miss)}.` : null; };
    const voters = [...this.alive].filter((id) => this._canVote(id));
    if (this.phase === 'DEAL') return say(waiting(this.seats.filter((id) => !this.left.has(id)), (id) => this.ready.has(id)) || 'Tout le monde a vu sa carte.');
    if (this.phase === 'MAYOR_ELECTION') return say(waiting([...this.alive], (id) => this.mayorVotes.has(id)) || 'Tout le monde a voté.');
    if (this.phase === 'DEBATE' || this.phase === 'RUNOFF') return say(this.votes.size ? waiting(voters, (id) => this.votes.has(id)) || 'Tout le monde a voté.' : 'Personne n\'a encore voté.');
    if (this.phase === 'HUNTER') return say(`${n(this.hunterId)} choisit sur son téléphone.`);
    if (this.phase === 'SUCCESSION') return say(`${n(this.successionFrom)} choisit sur son téléphone.`);
    if (this.phase === 'TIEBREAK') return say(`${n(this.mayorId)} choisit sur son téléphone.`);
    if (this.phase !== 'NIGHT') return say(null);
    const role = STEP_ROLE[this.step]; const who = this.step === 'WOLVES' ? this._aliveWolves() : role ? this._active(role) : [];
    if (role && !who.length) return { info: 'Ce rôle n\'est plus en jeu. Lis quand même, et attends quelques secondes : personne ne doit le deviner.', done: true, gone: true };
    const last = (h) => h.find((x) => x.n === this.night);
    switch (this.step) {
      case 'CUPIDON': return say(this.cupidDone ? `${n(who[0])} a choisi ${l(this.lovers)}.` : `${n(who[0])} choisit.`);
      case 'LOVERS': return say(`Les amoureux : ${l(this.lovers)}.`);
      case 'GUARD': return say(this.guardDone ? `${n(who[0])} protège ${n(this.guardTarget)}.` : `${n(who[0])} choisit.`);
      case 'WOLVES': {
        const v = who.filter((id) => this.wolfVotes.get(id)); const t = [...new Set(v.map((id) => this.wolfVotes.get(id)))];
        return say(!v.length ? `${l(who)} choisi${who.length > 1 ? 'ssen' : ''}t.` : t.length === 1 && v.length === who.length ? `${l(who)} ${who.length > 1 ? 'ont' : 'a'} choisi ${n(t[0])}.` : v.map((id) => `${n(id)} vise ${n(this.wolfVotes.get(id))}`).join('. ') + '.');
      }
      case 'WHITE_WOLF': return say(this.wwDone ? (this.wwTarget ? `${n(who[0])} dévore ${n(this.wwTarget)}.` : `${n(who[0])} ne dévore personne.`) : `${n(who[0])} choisit.`);
      case 'SEER': { const h = last(this.seerHistory); return say(h ? `${n(who[0])} regarde la carte de ${n(h.id)} : ${ROLES[h.role].label}.` : `${n(who[0])} choisit.`); }
      case 'FOX': return say(last(this.foxHistory) ? `${n(who[0])} a flairé.` : `${n(who[0])} choisit.`);
      case 'WITCH': {
        const v = this.wolfTarget ? `Victime : ${n(this.wolfTarget)}. ` : 'Pas de victime cette nuit. ';
        const did = [this.witchHeal && `sauve ${n(this.wolfTarget)}`, this.witchKill && `empoisonne ${n(this.witchKill)}`].filter(Boolean).join(' et ');
        return say(v + (this.witchDone ? `${n(who[0])} ${did || 'ne fait rien'}.` : `${n(who[0])} choisit.`));
      }
      case 'RAVEN': return say(this.ravenDone ? (this.ravenTarget ? `${n(who[0])} accuse ${n(this.ravenTarget)}.` : `${n(who[0])} n'accuse personne.`) : `${n(who[0])} choisit.`);
      case 'PIPER': return say(this.piperDone ? `Envoûtés : ${[...this.charmed].map(n).join(', ')}.` : `${n(who[0])} choisit.`);
      default: return say(null);
    }
  }

  getPrivateStateFor(playerId) {
    const role = this.assignments.get(playerId);
    if (!role) return { spectator: true };
    const alive = this.alive.has(playerId);
    const d = { role, alive };
    const step = this.phase === 'NIGHT' ? this.step : null;

    if (isWolf(role)) {
      d.pack = this.seats.filter((id) => isWolf(this.assignments.get(id)) && id !== playerId);
      if (step === 'WOLVES') {
        d.wolfVotes = Object.fromEntries(this.wolfVotes);
        d.wolfChat = this.wolfChat;
        d.spied = this.spying;
      }
    }
    if (this.powersLost && isVillager(role)) d.powerless = true;
    // Les envoûtés se reconnaissent entre eux ; le joueur de flûte les connaît tous
    if (role === 'joueur_flute' || (this.charmed.has(playerId) && step !== 'PIPER')) d.charmed = [...this.charmed];
    if (role === 'joueur_flute') d.piperDone = this.piperDone;
    if (role === 'renard') { d.foxHistory = this.foxHistory; d.foxLost = this.foxLost; }
    if (role === 'corbeau') { d.ravenDone = this.ravenDone; d.ravenTarget = this.ravenTarget; }
    if (role === 'ancien') d.ancientHit = this.ancientHit;
    if (this.lovers.includes(playerId)) d.lover = this.lovers.find((x) => x !== playerId);
    if (role === 'cupidon') { d.cupidDone = this.cupidDone; d.lovers = this.lovers; }
    if (role === 'voyante') d.seerHistory = this.seerHistory;
    if (role === 'garde') { d.guardLast = this.guardLast; d.guardDone = this.guardDone; d.guardTarget = this.guardTarget; }
    if (role === 'sorciere') {
      d.potions = this.potions;
      if (step === 'WITCH') { d.victim = this.wolfTarget && this.alive.has(this.wolfTarget) ? this.wolfTarget : null; d.witchDone = this.witchDone; }
    }
    if (role === 'loup_blanc' && step === 'WHITE_WOLF') d.wwDone = this.wwDone;
    if (role === 'petite_fille' && step === 'WOLVES' && alive) {
      d.spying = this.spying;
      if (this.spying) {
        // Messages anonymes : « Loup A », « Loup B »… (ordre d'arrivée dans la nuit)
        const letters = new Map();
        const tag = (id) => { if (!letters.has(id)) letters.set(id, String.fromCharCode(65 + letters.size)); return letters.get(id); };
        d.spyChat = this.wolfChat.map((m) => ({ who: tag(m.from), text: m.text, at: m.at }));
        const tally = {};
        for (const t of this.wolfVotes.values()) tally[t] = (tally[t] || 0) + 1;
        d.spyTargets = tally;
      }
    }
    if (this.phase === 'DEBATE' || this.phase === 'RUNOFF') d.myVote = this.votes.get(playerId) ?? null;
    if (this.phase === 'MAYOR_ELECTION') d.myVote = this.mayorVotes.get(playerId) ?? null;
    // Le chasseur et le maire qui ont encore un choix à faire ne voient pas les cartes avant de l'avoir fait
    const lastWord = this.hunterId === playerId || this.pendingHunters.includes(playerId) || this.successionFrom === playerId || this.pendingSuccession === playerId;
    if (!alive && this.options.deadSeeAll && !lastWord) {
      d.ghost = {
        roles: Object.fromEntries(this.assignments),
        lovers: this.lovers,
        charmed: [...this.charmed],
        secret: this.secret,
        wolfVotes: step === 'WOLVES' ? Object.fromEntries(this.wolfVotes) : null,
      };
    }
    return d;
  }

  _notHost(playerId) { return this._error(playerId, 'NOT_HOST', "Seul le maître du jeu peut faire ça."); }
  _error(playerId, code, message) {
    this.room.emitToPlayer(playerId, 'error', { code, message: message || code });
  }
}
