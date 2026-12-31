/** Lecture sûre des réglages envoyés par l'hôte : une valeur inconnue redevient la valeur par défaut. */
export const oneOf = (v, list, def) => { const hit = list.find((x) => String(x) === String(v)); return hit === undefined ? def : hit; };
export const yes = (v, def) => (typeof v === 'boolean' ? v : def);
export const between = (v, min, max, def) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };

/** Sorte de cartes : tout, des mots simples (un seul mot) ou des expressions. Trop peu de cartes : on garde tout. */
export const KINDS = ['tout', 'simple', 'phrase'];
export function ofKind(cards, kind) {
  if (kind !== 'simple' && kind !== 'phrase') return cards;
  const list = cards.filter((c) => /\s/.test(c.w) === (kind === 'phrase'));
  return list.length >= 25 ? list : cards;
}
