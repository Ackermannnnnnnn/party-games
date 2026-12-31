/** Les équipes, avec les mêmes couleurs dans tous les jeux (l'ordre est celui du serveur, core/teams.js). */
export const TEAMS = [
  { name: 'rouge', text: 'text-rose-300', soft: 'bg-rose-500/10 ring-rose-400/40', bg: 'bg-rose-600', dot: 'bg-rose-500' },
  { name: 'bleue', text: 'text-sky-300', soft: 'bg-sky-500/10 ring-sky-400/40', bg: 'bg-sky-600', dot: 'bg-sky-500' },
  { name: 'verte', text: 'text-emerald-300', soft: 'bg-emerald-500/10 ring-emerald-400/40', bg: 'bg-emerald-600', dot: 'bg-emerald-500' },
  { name: 'jaune', text: 'text-amber-200', soft: 'bg-amber-500/10 ring-amber-300/40', bg: 'bg-amber-600', dot: 'bg-amber-400' },
  { name: 'violette', text: 'text-violet-300', soft: 'bg-violet-500/10 ring-violet-400/40', bg: 'bg-violet-600', dot: 'bg-violet-500' },
];
export const teamStyle = (t) => TEAMS[((t % TEAMS.length) + TEAMS.length) % TEAMS.length];
export const teamName = (t) => `Équipe ${teamStyle(t).name}`;

const GROUP = { 2: 'duos', 3: 'trios', 4: 'groupes de 4', 5: 'groupes de 5' };
/** « 3 duos », « 2 contre 3 », « 3 équipes (3, 3, 4) ». */
export function planLabel(n, sizes) {
  if (!n) return 'Chacun pour soi';
  const even = sizes.every((s) => s === sizes[0]);
  if (n === 2) return `${sizes[1]} contre ${sizes[0]}`;
  if (even) return `${n} ${GROUP[sizes[0]] || `équipes de ${sizes[0]}`}`;
  return `${n} équipes (${[...sizes].sort((a, b) => a - b).join(', ')})`;
}

/** Couleur du prénom d'un joueur selon son équipe ; `other` sans équipes. */
export const teamTint = (lineup, id, other = '') => (lineup?.of?.[id] === undefined ? other : teamStyle(lineup.of[id]).text);
