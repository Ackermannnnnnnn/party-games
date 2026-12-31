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

export class BaseGame {
  static id = 'base';
  static minPlayers = 2;
  static maxPlayers = 12;
  static label = 'Base Game';
  /** Accepte des joueurs sans téléphone (on se prête celui d'un autre). */
  static guests = false;
  /** Réglages que l'hôte peut changer sans arrêter la partie (ils servent dès le tour ou la manche d'après). */
  static live = [];

  constructor(room, options = {}) {
    this.room = room;
    this.options = options;
    this.id = this.constructor.id;
    this.phase = 'INIT';
    this._timers = new Set();
    this._matchStartedAt = Date.now(); // pour la durée dans l'historique
  }

  // À surcharger ↓
  start() { throw new Error('start() not implemented'); }
  handleAction(_playerId, _type, _payload) { throw new Error('handleAction() not implemented'); }
  getPublicState() { return { phase: this.phase }; }
  getPrivateStateFor(_playerId) { return {}; }
  /** Un téléphone vient de se déconnecter ou de revenir : ne pas attendre sa réponse. */
  onPresence(_playerId) {}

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
