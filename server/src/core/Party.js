/**
 * Mode soirée : une liste de jeux joués à la suite, avec un classement cumulé.
 *
 *   programme → (salle d'attente : l'hôte règle et lance le jeu n) → partie → points → jeu suivant → … → podium
 *
 * Seule la première partie terminée de chaque étape rapporte des points (« Rejouer » est pour le plaisir).
 * Les joueurs sont suivis par pseudo : quelqu'un qui revient après une coupure garde ses points.
 */
export const MAX_STEPS = 12;
const PLACE_POINTS = [10, 7, 5, 3];
const LOW_POINTS = 1;
const CAMP_WIN = 8;
const CAMP_LOSS = 2;
const COOP_POINTS = 3;

export function partyPoints(kind, standing) {
  if (kind === 'coop') return COOP_POINTS;
  if (kind === 'camp') return standing.win ? CAMP_WIN : CAMP_LOSS;
  return PLACE_POINTS[standing.rank - 1] ?? LOW_POINTS;
}

const keyOf = (pseudo) => String(pseudo || '').trim().toLowerCase();

export class Party {
  constructor(gameIds) {
    this.id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    this.steps = gameIds.slice(0, MAX_STEPS).map((gameId) => ({ gameId, status: 'todo', gains: null }));
    this.index = 0;
    this.finished = false;
    this.scores = new Map(); // pseudo en minuscules → { pseudo, avatar, points, wins }
  }

  get current() { return this.finished ? null : this.steps[this.index] || null; }

  /** Fin d'une partie. Renvoie true si elle a compté. */
  record(gameId, kind, standings, playerOf) {
    const step = this.current;
    if (!step || step.gameId !== gameId || step.status === 'done') return false;
    step.gains = [];
    for (const s of standings) {
      const p = playerOf(s.id);
      if (!p?.pseudo) continue;
      const pts = partyPoints(kind, s);
      const k = keyOf(p.pseudo);
      const cur = this.scores.get(k) || { pseudo: p.pseudo, avatar: p.avatar || null, points: 0, wins: 0 };
      cur.pseudo = p.pseudo; cur.avatar = p.avatar || cur.avatar; cur.points += pts; if (s.win) cur.wins += 1;
      this.scores.set(k, cur);
      step.gains.push({ pseudo: p.pseudo, points: pts, win: s.win });
    }
    step.gains.sort((a, b) => b.points - a.points);
    step.status = 'done';
    return true;
  }

  /** Passe à l'étape suivante (l'étape en cours est notée « passée » si elle n'a pas été jouée). */
  next() {
    if (this.finished) return;
    const step = this.current;
    if (step && step.status !== 'done') step.status = 'skipped';
    if (this.index >= this.steps.length - 1) this.finished = true;
    else this.index += 1;
  }

  ranking() {
    const list = [...this.scores.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.pseudo.localeCompare(b.pseudo));
    return list.map((r) => ({ ...r, rank: 1 + list.filter((o) => o.points > r.points || (o.points === r.points && o.wins > r.wins)).length }));
  }

  toPublic() {
    return { id: this.id, steps: this.steps, index: this.index, finished: this.finished, ranking: this.ranking() };
  }
}
