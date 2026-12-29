/**
 * Mémoire des cartes déjà vues, par salle : elle survit à « Rejouer », au changement de réglages et passe
 * d'un jeu à l'autre (Mimes et mots, Sur le front, Dessine, devine et Qui suis-je ? partagent les mêmes mots).
 */
const MAX = 1200;
const key = (w) => String(w).toLowerCase();
const memory = (room, bag) => ((room._seenCards ||= {})[bag] ||= []);

function mix(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function markSeen(room, words, bag = 'mots') {
  const now = new Set([words].flat().map(key));
  room._seenCards = { ...room._seenCards, [bag]: [...now, ...memory(room, bag).filter((w) => !now.has(w))].slice(0, MAX) };
}

/**
 * Ordre de pioche de cartes `{ w }` : jamais vues d'abord, puis celles vues il y a le plus longtemps.
 * `own` (cartes de l'hôte) passent devant ; avec `spread`, elles sont mêlées à deux fois plus de cartes du jeu.
 */
export function freshOrder(room, base, own = [], { bag = 'mots', spread = false } = {}) {
  const rank = new Map(memory(room, bag).map((w, i) => [w, i]));
  const mine = new Set(own.map((c) => key(c.w)));
  const rest = base.filter((c) => !mine.has(key(c.w)));
  const isNew = (c) => !rank.has(key(c.w));
  const ownNew = mix(own.filter(isNew)); const restNew = mix(rest.filter(isNew));
  const n = spread ? ownNew.length * 2 : 0;
  const head = spread ? mix([...ownNew, ...restNew.slice(0, n)]) : ownNew;
  const old = [...own, ...rest].filter((c) => !isNew(c)).sort((a, b) => rank.get(key(b.w)) - rank.get(key(a.w)));
  const half = Math.ceil(old.length / 2); // mélangées par moitié : les dernières vues ne reviennent pas tout de suite
  return [...head, ...restNew.slice(n), ...mix(old.slice(0, half)), ...mix(old.slice(half))];
}
