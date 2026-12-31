import { CHARACTERS } from '../whoisit/characters.js';
import { CATEGORIES } from '../mimes/words.js';

/**
 * Cartes de « Qui suis-je ? ». Une carte que le devineur ne connaît pas gâche la manche : les paquets cochés
 * au départ (`def`) ne contiennent que des noms connus de tous, les autres sont à choisir entre fans.
 * `kind` est le premier indice, donné dès le début : « un animal », « un métier »…
 */
const FAMOUS = new Set(['Iron Man', 'Hulk', 'Spider-Man', 'Thor', 'Captain America', 'Batman', 'Superman', 'Wonder Woman', 'Joker', 'Mickey', 'Donald', 'Dingo', 'Elsa', 'Olaf', 'Simba', 'Ariel', 'Aladdin', "Buzz l'Éclair", 'Woody', 'Némo', 'Homer', 'Bart', 'Yoda', 'Dark Vador', 'Chewbacca', 'Goku', 'Naruto', 'Pikachu', 'Mario', 'Luigi', 'Sonic', 'Pac-Man', 'Jack Sparrow', 'Indiana Jones', 'James Bond', 'Rocky', 'Terminator', 'Harry Potter', 'Hermione', 'Voldemort', 'Gandalf', 'Shrek', 'Mercredi']);
const NOT_KNOWN = new Set(['Antilope', 'Belette', 'Blaireau', 'Bousier', 'Chacal', 'Élan', 'Étoile de mer', 'Faisan', 'Fouine', 'Frelon', 'Lémurien', 'Lynx', 'Mangouste', 'Mille-pattes', 'Morse', 'Moustique tigre', 'Ornithorynque', 'Orang-outan', 'Orque', 'Phacochère', 'Raie', 'Suricate', 'Tatou', 'Yack', 'Ver de terre', 'Raton laveur',
  'Agent immobilier', 'Carreleur', 'Chorégraphe', 'Concierge', 'Couvreur', 'Grutier', 'Kinésithérapeute', 'Majordome', 'Moniteur d\'auto-école', 'Notaire', 'Orthophoniste', 'Ouvreuse de cinéma', 'Paysagiste', 'Ramoneur', 'Souffleur de verre', 'Standardiste', 'Vigneron',
  'Fantômas', 'Gaston Lagaffe', 'Homme invisible', 'La Mort et sa faux', 'Le Père Fouettard', 'Neptune', 'Mona Lisa', 'Toutânkhamon', 'Vercingétorix', 'Barbe Bleue', 'Zlatan Ibrahimović', 'Romelu Lukaku', 'Capitaine Crochet']);

const heroes = (keep) => CHARACTERS.filter(keep).map((c) => ({ w: c.name, char: c.id }));
const words = (id) => CATEGORIES.find((c) => c.id === id).words.filter((w) => !NOT_KNOWN.has(w)).map((w) => ({ w }));
const cat = (...cats) => heroes((c) => cats.includes(c.cat));

const DECKS = [
  { id: 'connus', label: 'Personnages très connus', icon: '⭐', kind: 'un personnage', def: true, cards: heroes((c) => FAMOUS.has(c.name)) },
  { id: 'gens', label: 'Célébrités et légendes', icon: '🎤', kind: 'une célébrité ou un personnage', def: true, cards: words('gens') },
  { id: 'animaux', label: 'Animaux', icon: '🦁', kind: 'un animal', def: true, cards: words('animaux') },
  { id: 'metiers', label: 'Métiers', icon: '👩‍🚒', kind: 'un métier', def: true, cards: words('metiers') },
  { id: 'objets', label: 'Objets', icon: '🔧', kind: 'un objet', cards: words('objets') },
  { id: 'manger', label: 'À manger', icon: '🍕', kind: 'quelque chose qui se mange ou se boit', cards: words('manger') },
  { id: 'lieux', label: 'Lieux', icon: '🗼', kind: 'un lieu', cards: words('lieux') },
  { id: 'ecran', label: 'Films et séries', icon: '🎬', kind: 'un film ou une série', cards: words('ecran') },
  { id: 'heros', label: 'Tous les super-héros', icon: '🦸', kind: 'un super-héros ou un méchant', cards: cat('marvel', 'dc') },
  { id: 'toons', label: 'Dessins animés', icon: '🏰', kind: 'un personnage de dessin animé', cards: cat('disney', 'simpsons') },
  { id: 'cine', label: 'Héros de films et séries', icon: '🍿', kind: 'un personnage de film ou de série', cards: cat('cinema', 'starwars') },
  { id: 'jeux', label: 'Jeux vidéo', icon: '🎮', kind: 'un personnage de jeu vidéo', cards: cat('gaming') },
  { id: 'anime', label: 'Anime (fans)', icon: '🎌', kind: 'un personnage d\'anime', cards: cat('anime') },
].map((d) => ({ ...d, cards: d.cards.map((c) => ({ ...c, icon: d.icon, kind: d.kind })) }));
const BY_ID = new Map(DECKS.map((d) => [d.id, d]));

export const DEFAULT_DECKS = DECKS.filter((d) => d.def).map((d) => d.id);
export const listDecks = () => DECKS.map(({ id, label, icon, cards }) => ({ id, label, icon, count: cards.length }));
export const cleanDecks = (raw) => { const ids = Array.isArray(raw) ? [...new Set(raw.filter((id) => BY_ID.has(id)))] : []; return ids.length ? ids : [...DEFAULT_DECKS]; };

/** Cartes des paquets choisis, sans doublon. */
export function cardsOf(ids) {
  const out = new Map();
  for (const id of cleanDecks(ids)) for (const c of BY_ID.get(id).cards) if (!out.has(c.w.toLowerCase())) out.set(c.w.toLowerCase(), c);
  return [...out.values()];
}

/** Indices qui tombent avec le temps : 1 = première lettre, 2 = une lettre par mot et les longueurs, 3 = une lettre sur deux. */
export function maskOf(word, level) {
  if (level < 1) return null;
  if (level === 1) return `${[...word][0].toUpperCase()}…`;
  let i = -1;
  return [...word].map((c, k, all) => {
    if (!/[\p{L}\p{N}]/u.test(c)) { i = -1; return c; }
    i += 1;
    return i === 0 || (level >= 3 && i % 2 === 0) ? c : '_';
  }).join('');
}
