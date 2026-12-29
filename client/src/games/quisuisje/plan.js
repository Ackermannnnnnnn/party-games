/** Mêmes règles que le serveur (QuiSuisJeGame) : un test vérifie qu'elles restent identiques. */
export const formatFor = (format, n) => (format === 'fixe' || format === 'tournant' ? format : n % 2 ? 'tournant' : 'fixe');
export const roundsFor = (format, n, laps) => (formatFor(format, n) === 'fixe' ? 2 + 2 * laps : (n % 2 ? n : n - 1) * laps);

export function explain(format, n) {
  const odd = n % 2 === 1;
  if (formatFor(format, n) === 'fixe') {
    return odd
      ? 'Les mêmes équipes toute la partie. Dans l\'équipe de trois, un joueur devine, les deux autres répondent, et on tourne.'
      : `${n / 2} équipes de deux, les mêmes toute la partie. Dans chaque équipe, on devine chacun son tour.`;
  }
  return odd
    ? `À chaque manche, un joueur différent est maître du jeu : il choisit les cartes et ne joue pas. Les autres jouent en duo. En ${n} manches, chacun joue une fois avec chaque autre joueur et marque ses propres points.`
    : 'Les duos changent à chaque manche, et chacun marque ses propres points.';
}
