import { BaseGame } from '../../core/BaseGame.js';

/**
 * Base des jeux « autour d'une table » : noms et scores gardés même si quelqu'un part,
 * boutons de l'hôte (rejouer, retour au salon), arrivées en cours de partie.
 */
export class TableGame extends BaseGame {
  constructor(room, options = {}) {
    super(room, options);
    this.names = new Map();
    this.scores = new Map();
  }

  resetTable() {
    this.clearAllTimers();
    this.names = new Map();
    this.scores = new Map();
    for (const id of this.here()) this.know(id);
  }

  know(id) {
    const p = this.room.players.get(id);
    if (!p) return;
    this.names.set(id, { pseudo: p.pseudo, avatar: p.avatar });
    if (!this.scores.has(id)) this.scores.set(id, 0);
  }

  /** Joueurs connectés. */
  here() { return this.playerIds.filter((id) => this.room.players.get(id)?.connected !== false); }
  /** L'hôte, ou tout le monde quand on est réunis. */
  isHost(pid) { return this.room.canLead(pid); }
  add(id, pts) { if (this.scores.has(id)) this.scores.set(id, this.scores.get(id) + pts); }
  person(id) { return { id, ...(this.names.get(id) || { pseudo: '?', avatar: null }) }; }
  people() { return [...this.names.keys()].map((id) => ({ ...this.person(id), here: this.room.players.get(id)?.connected ?? false })); }
  ranking() { return [...this.scores].map(([id, score]) => ({ ...this.person(id), score })).sort((a, b) => b.score - a.score); }
  say(pid, message, code = 'INFO') { this.room.emitToPlayer(pid, 'error', { code, message }); }

  /** Échéance affichée + minuteur, en une fois. */
  until(ms, fn) { this.clearAllTimers(); this.endsAt = Date.now() + ms; this.setTimer(ms, fn); }

  /** Actions communes ; renvoie true si l'action a été traitée. */
  common(pid, type) {
    if (type === 'restart') { if (this.isHost(pid) && this.phase === 'GAME_OVER') this.start(); return true; }
    if (type === 'endGame') { if (this.isHost(pid)) { this.cleanup(); this.room.endGame({ game: this.id }); } return true; }
    return false;
  }

  onPlayerJoinedMidGame(id) { if (this.phase !== 'GAME_OVER') this.know(id); this.room.emitGameState(); }
  onPlayerLeft() { this.room.emitGameState(); }
}

/** Cartes écrites par l'hôte : une par ligne, nettoyées, sans doublon. */
export function customCards(raw, { max = 200, len = 60 } = {}) {
  const lines = (typeof raw === 'string' ? raw : '').slice(0, 30_000).split('\n');
  const out = new Map();
  for (const l of lines) {
    const t = l.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, len);
    if (t && !out.has(t.toLowerCase())) out.set(t.toLowerCase(), t);
    if (out.size >= max) break;
  }
  return [...out.values()];
}
