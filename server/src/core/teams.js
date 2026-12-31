/**
 * Équipes : une seule façon de les composer pour tous les jeux qui s'y prêtent.
 *
 * Un jeu déclare ce qu'il accepte (`static teams`, ou `static teamsFor(options, { together })`) :
 *   { solo: true, min: 2, max: 5, minSize: 2 }   solo : on peut aussi jouer chacun pour soi
 * La composition vit dans la room : elle sert d'une partie à l'autre tant qu'elle reste valable.
 */
export const TEAM_NAMES = ['rouge', 'bleue', 'verte', 'jaune', 'violette'];
export const MAX_TEAMS = TEAM_NAMES.length;

export function ruleFor(GameClass, options = {}, ctx = {}) {
  const r = GameClass?.teamsFor ? GameClass.teamsFor(options || {}, ctx) : GameClass?.teams;
  return r ? { solo: false, min: 2, max: MAX_TEAMS, minSize: 2, ...r } : null;
}

/** Tailles d'équipes équilibrées : 7 joueurs en 3 équipes → [3, 2, 2]. */
export const sizesOf = (n, count) => Array.from({ length: count }, (_, t) => Math.floor(n / count) + (t < n % count ? 1 : 0));

/** Nombres d'équipes possibles à n joueurs (0 : chacun pour soi). */
export function choicesFor(rule, n) {
  if (!rule) return [];
  const out = rule.solo ? [0] : [];
  for (let c = rule.min; c <= rule.max; c++) if (Math.floor(n / c) >= rule.minSize) out.push(c);
  return out;
}

/** Le choix de l'hôte s'il est encore possible, sinon le plus proche. */
export function planFor(rule, n, wanted) {
  const list = choicesFor(rule, n);
  if (!list.length) return null;
  if (list.includes(wanted)) return wanted;
  if (wanted > 0) { const teams = list.filter((c) => c > 0); if (teams.length) return teams.reduce((a, b) => (Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a)); }
  return list[0];
}

const mix = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Tirage au sort équilibré. */
export function deal(ids, count) {
  const order = mix(Array.from({ length: count }, (_, t) => t)); // l'équipe la plus nombreuse n'est pas toujours la rouge
  return new Map(mix(ids).map((id, i) => [id, order[i % count]]));
}

export const membersOf = (of, t) => [...of].filter(([, x]) => x === t).map(([id]) => id);
export const smallest = (of, count) => sizesNow(of, count).reduce((best, s, t, all) => (s < all[best] ? t : best), 0);
export const sizesNow = (of, count) => { const s = Array(count).fill(0); for (const t of of.values()) if (t >= 0 && t < count) s[t] += 1; return s; };

/** Points d'équipe. Équipes de tailles différentes : on ramène tout à la taille de la plus grande, sinon elle gagne toujours. */
export function scoreBoard(of, count, scoreOf) {
  const teams = Array.from({ length: count }, (_, t) => ({ t, ids: membersOf(of, t) })).filter((x) => x.ids.length);
  const big = Math.max(1, ...teams.map((x) => x.ids.length));
  return teams.map((x) => ({ ...x, score: Math.round((x.ids.reduce((s, id) => s + (Number(scoreOf(id)) || 0), 0) * big) / x.ids.length) }));
}
