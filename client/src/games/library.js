/**
 * Fiches des jeux : étiquettes (filtres de la salle d'attente) et durée. Les règles sont dans guides.js.
 * tags : reunis · distance · duo (jouable à 2) · equipe · bluff · mots · culture
 */
export const LIBRARY = {
  imposter: { tags: ['reunis', 'distance', 'bluff'], time: '10 min' },
  quiz: { tags: ['reunis', 'distance', 'duo', 'culture', 'equipe'], time: '10 min' },
  petitbac: { tags: ['reunis', 'distance', 'mots', 'equipe', 'duo'], time: '15 min' },
  werewolf: { tags: ['reunis', 'distance', 'bluff', 'equipe'], time: '20 à 40 min' },
  telephone: { tags: ['reunis', 'distance'], time: '10 à 15 min' },
  bombparty: { tags: ['reunis', 'distance', 'duo', 'mots', 'equipe'], time: '5 à 10 min' },
  cemantix: { tags: ['reunis', 'distance', 'duo', 'mots', 'equipe'], time: '10 min' },
  codenames: { tags: ['reunis', 'distance', 'duo', 'equipe', 'mots'], time: '15 à 20 min' },
  blindtest: { tags: ['reunis', 'distance', 'duo', 'culture', 'equipe'], time: '10 min' },
  liarsbar: { tags: ['reunis', 'distance', 'duo', 'bluff', 'equipe'], time: '10 min' },
  whoisit: { tags: ['reunis', 'distance', 'duo', 'equipe'], time: '5 à 10 min' },
  quisuisje: { tags: ['reunis', 'distance', 'equipe', 'duo'], time: '15 à 20 min' },
  prophunt: { tags: ['distance', 'duo', 'equipe'], time: '10 à 15 min' },
  mimes: { tags: ['reunis', 'equipe', 'mots'], time: '20 min' },
  front: { tags: ['reunis', 'duo', 'mots', 'equipe'], time: '10 min' },
  verite: { tags: ['reunis', 'distance', 'duo'], time: 'à volonté' },
  dessin: { tags: ['reunis', 'distance', 'duo', 'equipe'], time: '10 à 15 min' },
  bluff: { tags: ['reunis', 'distance', 'duo', 'bluff', 'culture', 'equipe'], time: '10 à 15 min' },
  quidenous: { tags: ['reunis', 'distance'], time: '10 min' },
  des: { tags: ['reunis', 'distance', 'duo', 'bluff', 'equipe'], time: '10 à 15 min' },
};

export const FILTERS = [
  { id: 'tous', label: 'Tous' },
  { id: 'reunis', label: 'Dans la même pièce' },
  { id: 'distance', label: 'À distance' },
  { id: 'duo', label: 'À deux' },
  { id: 'equipe', label: 'Duos, trios, équipes' },
  { id: 'bluff', label: 'Bluff' },
  { id: 'mots', label: 'Mots' },
  { id: 'culture', label: 'Culture' },
];
