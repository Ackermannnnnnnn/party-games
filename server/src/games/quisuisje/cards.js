import { CHARACTERS } from '../whoisit/characters.js';
import { CATEGORIES } from '../mimes/words.js';

/** Cartes de « Qui suis-je ? » : les personnages du site (avec leur image) et les mots qui se devinent par oui ou non. */
const HEROES = [
  { id: 'heros', label: 'Super-héros', icon: '🦸', cats: ['marvel', 'dc'] },
  { id: 'toons', label: 'Dessins animés', icon: '🏰', cats: ['disney', 'simpsons'] },
  { id: 'cine', label: 'Héros de films et séries', icon: '🍿', cats: ['cinema', 'starwars'] },
  { id: 'jeux', label: 'Jeux vidéo', icon: '🎮', cats: ['gaming'] },
  { id: 'anime', label: 'Anime', icon: '🎌', cats: ['anime'] },
];

const DECKS = [
  ...HEROES.map(({ id, label, icon, cats }) => ({ id, label, icon, cards: CHARACTERS.filter((c) => cats.includes(c.cat)).map((c) => ({ w: c.name, icon, char: c.id })) })),
  // « Actions » ne se devine pas avec « est-ce que je suis… ? »
  ...CATEGORIES.filter((c) => c.id !== 'actions').map(({ id, label, icon, words }) => ({ id, label, icon, cards: words.map((w) => ({ w, icon })) })),
];
const BY_ID = new Map(DECKS.map((d) => [d.id, d]));

export const listDecks = () => DECKS.map(({ id, label, icon, cards }) => ({ id, label, icon, count: cards.length }));
export const cleanDecks = (raw) => (Array.isArray(raw) ? [...new Set(raw.filter((id) => BY_ID.has(id)))] : []);

/** Cartes des paquets choisis (aucun = tous), sans doublon. */
export function cardsOf(ids) {
  const out = new Map();
  for (const d of ids?.length ? ids.map((id) => BY_ID.get(id)) : DECKS) for (const c of d.cards) if (!out.has(c.w.toLowerCase())) out.set(c.w.toLowerCase(), c);
  return [...out.values()];
}
