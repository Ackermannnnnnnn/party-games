/**
 * Classe abstraite. Tout jeu doit l'étendre.
 *
 * Convention :
 *   - Le jeu ne connaît PAS Socket.io directement.
 *   - Il interagit avec la room via : this.room.broadcast / emitToPlayer / emitGameState
 *   - Toute action joueur passe par handleAction(playerId, type, payload)
 *   - getPublicState() = données vues par tous
 *   - getPrivateStateFor(playerId) = données privées (rôles, mots secrets...)
 */
import { onGamePhase, FINAL_PHASES } from '../history/history.js';
import { membersOf, scoreBoard, smallest } from './teams.js';

export class BaseGame {
  static id = 'base';
  static minPlayers = 2;
  static maxPlayers = 12;
  static label = 'Base Game';
  /** Accepte des joueurs sans téléphone (on se prête celui d'un autre). */
  static guests = false;
  /** Équipes acceptées (voir core/teams.js) ; null : ce jeu se joue sans équipes. */
  static teams = null;
  /** Actions permises au maître du jeu quand il ne joue pas, en plus de celles qui font avancer la partie. */
  static masterActions = [];
  /** Réglages que l'hôte peut changer sans arrêter la partie (ils servent dès le tour ou la manche d'après). */
  static live = [];

  constructor(room, options = {}) {
    this.room = room;
    this.options = options;
    this.id = this.constructor.id;
    this.phase = 'INIT';
    this._timers = new Set();
    this.lineup = null; // { n, of: Map(id → équipe) } quand on joue en équipes, posé par la room avant start()
    this._matchStartedAt = Date.now(); // pour la durée dans l'historique
  }

  // À surcharger ↓
  start() { throw new Error('start() not implemented'); }
  handleAction(_playerId, _type, _payload) { throw new Error('handleAction() not implemented'); }
  getPublicState() { return { phase: this.phase }; }
  getPrivateStateFor(_playerId) { return {}; }
  /** Un téléphone vient de se déconnecter ou de revenir : ne pas attendre sa réponse. */
  onPresence(_playerId) {}

  // ───────── Équipes ─────────
  teamOf(id) { return this.lineup?.of.get(id) ?? null; }
  sameTeam(a, b) { const t = this.teamOf(a); return t !== null && t === this.teamOf(b); }
  /** Joueurs présents d'une équipe. */
  teamIds(t) { return this.lineup ? membersOf(this.lineup.of, t).filter((id) => this.room.players.has(id)) : []; }
  /** Le maître du jeu de la salle quand il anime sans jouer, sinon null. */
  get gm() { const h = this.room.hostId; return h && !this.room.players.has(h) ? h : null; }
  /** Ordre de passage où les équipes alternent (sans équipes : au hasard). */
  seating(ids) {
    const mixed = this.shuffle(ids);
    if (!this.lineup) return mixed;
    const rows = Array.from({ length: this.lineup.n }, (_, t) => mixed.filter((id) => this.teamOf(id) === t)).sort((a, b) => b.length - a.length);
    const out = [];
    for (let k = 0; out.length < mixed.length; k++) for (const r of rows) if (r[k]) out.push(r[k]);
    return out;
  }
  /** À qui le tour après `from` ? L'équipe suivante, puis dans cette équipe celui qui n'a pas joué depuis le plus longtemps. */
  nextFoe(from, ids) {
    this._turnSeq = (this._turnSeq || 0) + 1; (this._lastTurn ||= new Map()).set(from, this._turnSeq);
    const n = this.lineup.n; const mine = this.teamOf(from) ?? 0;
    for (let k = 1; k <= n; k++) {
      const list = ids.filter((id) => this.teamOf(id) === (mine + k) % n && (id !== from || k === n));
      if (list.length) return list.reduce((a, b) => ((this._lastTurn.get(b) || 0) < (this._lastTurn.get(a) || 0) ? b : a));
    }
    return null;
  }
  /** Reste-t-il au plus un camp en jeu ? */
  oneSideLeft(aliveIds) { return this.lineup ? new Set(aliveIds.map((id) => this.teamOf(id))).size <= 1 : aliveIds.length <= 1; }
  /** Classement d'équipes d'un jeu d'élimination : la dernière debout gagne. value(id) : vies, dés… ; out : éliminés dans l'ordre. */
  survivalBoard(value, out) {
    return Array.from({ length: this.lineup.n }, (_, t) => {
      const ids = membersOf(this.lineup.of, t); const left = ids.reduce((s, id) => s + (value(id) || 0), 0);
      return { t, ids, value: left, score: left > 0 ? 1000 + left : 1 + Math.max(-1, ...ids.map((id) => out.indexOf(id))) };
    }).filter((x) => x.ids.length);
  }
  /** Points d'un joueur, pour le total de son équipe. */
  scoreOf(id) { return this.scores instanceof Map ? this.scores.get(id) || 0 : 0; }
  /** Classement des équipes : [{ t, ids, score, out? }]. null : le jeu affiche lui-même ses équipes. */
  teamBoard() { return this.lineup ? scoreBoard(this.lineup.of, this.lineup.n, (id) => this.scoreOf(id)) : null; }
  /** Quelqu'un arrive en cours de partie : il va dans l'équipe la moins nombreuse. */
  enroll(id) { if (this.lineup && !this.lineup.of.has(id)) this.lineup.of.set(id, smallest(new Map([...this.lineup.of].filter(([x]) => this.room.players.has(x))), this.lineup.n)); }

  /** Réglages vérifiés à partir de valeurs brutes. */
  _clean(raw) { return this.constructor.sanitize ? this.constructor.sanitize(raw) : this._sanitizeOptions(raw); }

  /** Change des réglages en cours de partie ; renvoie ceux qui ont vraiment changé. */
  tune(patch) {
    const keys = this.constructor.live.filter((k) => Object.hasOwn(patch || {}, k));
    const clean = this._clean({ ...this.options, ...Object.fromEntries(keys.map((k) => [k, patch[k]])) });
    const changed = keys.filter((k) => JSON.stringify(clean[k]) !== JSON.stringify(this.options[k]));
    for (const k of changed) this.options[k] = clean[k];
    if (changed.length) this.room.emitGameState();
    return Object.fromEntries(changed.map((k) => [k, this.options[k]]));
  }

  // ───────── Helpers FSM ─────────
  setPhase(newPhase) {
    const prev = this.phase;
    if (prev !== newPhase) this._phaseAt = Date.now();
    this.phase = newPhase;
    if (!this._matchStartedAt && FINAL_PHASES[this.id] !== newPhase) this._matchStartedAt = Date.now();
    this.room.emitGameState();
    // Fin de partie : on l'ajoute à l'historique (admin)
    if (prev !== newPhase) onGamePhase(this, newPhase);
  }

  setTimer(ms, fn) {
    const t = setTimeout(() => {
      this._timers.delete(t);
      try {
        fn();
      } catch (e) {
        // Une erreur dans un minuteur ne doit jamais faire tomber le serveur
        console.error(`[${this.id}] timer error in room ${this.room?.code}:`, e);
        try { this.room.emitGameState(); } catch {}
      }
    }, ms);
    this._timers.add(t);
    return t;
  }

  clearAllTimers() {
    for (const t of this._timers) clearTimeout(t);
    this._timers.clear();
  }

  cleanup() {
    this.clearAllTimers();
  }

  // ───────── Helpers logique ─────────
  get playerIds() { return [...this.room.players.keys()]; }
  get playerCount() { return this.room.players.size; }

  pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
}
